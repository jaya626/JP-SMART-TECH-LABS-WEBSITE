
const mockResetPasswordForEmail = jest.fn();
const mockSignInWithPassword = jest.fn();
const mockGetUser = jest.fn();
const mockUpdateUserById = jest.fn();
const mockAdminSignOut = jest.fn();

jest.mock("../../src/database/supabase", () => ({
    supabaseAdmin: {
        auth: {
            getUser: mockGetUser,
            admin: {
                updateUserById: mockUpdateUserById,
                signOut: mockAdminSignOut
            }
        }
    },

    createSupabaseAuthClient: jest.fn(() => ({
        auth: {
            resetPasswordForEmail: mockResetPasswordForEmail,
            signInWithPassword: mockSignInWithPassword
        }
    }))
}));

// Supabase-mailer fallback (Resend not configured). The Resend path is
// covered in auth.password-reset-resend.test.js.
jest.mock("../../src/services/email.service", () => ({
    isEmailConfigured: jest.fn(() => false),
    sendVerificationEmail: jest.fn(),
    sendPasswordResetEmail: jest.fn(),
    sendWelcomeEmail: jest.fn()
}));

const {
    requestPasswordReset,
    resetPassword,
    loginCustomer
} = require("../../src/modules/auth/auth.service");

// Builds an unsigned JWT-shaped token. Signature checks are done by
// Supabase (mocked getUser), the service only reads the amr claim.
const makeToken = (amr) => {
    const encode = (value) =>
        Buffer.from(JSON.stringify(value)).toString("base64url");

    return `${encode({ alg: "HS256" })}.${encode({ sub: "user-1", amr })}.sig`;
};

const now = () => Math.floor(Date.now() / 1000);

const userAskedAt = (minutesAgo) => ({
    data: {
        user: {
            id: "user-1",
            email: "user@example.com",
            recovery_sent_at: minutesAgo === null ? undefined : new Date(Date.now() - minutesAgo * 60000).toISOString()
        }
    },
    error: null
});

beforeEach(() => {
    jest.clearAllMocks();
    mockGetUser.mockResolvedValue(userAskedAt(2));
    mockSignInWithPassword.mockResolvedValue({ data: {}, error: { code: "invalid_credentials", status: 400 } });
    mockUpdateUserById.mockResolvedValue({ data: {}, error: null });
    mockAdminSignOut.mockResolvedValue({ error: null });
});

describe("Request password reset", () => {
    test("returns a generic message when the email is sent", async () => {
        mockResetPasswordForEmail.mockResolvedValue({ error: null });

        const result = await requestPasswordReset("user@example.com");

        expect(result.message).toMatch(/If an account exists/);
        expect(mockResetPasswordForEmail).toHaveBeenCalledWith(
            "user@example.com",
            expect.objectContaining({
                redirectTo: expect.stringMatching(/\/reset-password$/)
            })
        );
    });

    test("does not reveal unknown accounts", async () => {
        mockResetPasswordForEmail.mockResolvedValue({
            error: { code: "user_not_found", message: "User not found" }
        });

        const result = await requestPasswordReset("nobody@example.com");

        expect(result.message).toMatch(/If an account exists/);
    });

    test("reports email rate limits", async () => {
        mockResetPasswordForEmail.mockResolvedValue({
            error: { code: "over_email_send_rate_limit", message: "rate limit" }
        });

        await expect(requestPasswordReset("user@example.com"))
            .rejects.toMatchObject({ statusCode: 429 });
    });
});

describe("Reset password", () => {
    // Supabase marks sessions from an emailed link as "otp".
    test.each(["otp", "recovery"])("updates the password with a fresh %s session", async (method) => {
        const token = makeToken([{ method, timestamp: now() - 60 }]);

        const result = await resetPassword(token, "NewPass123");

        expect(result.message).toMatch(/Password updated/);
        expect(mockUpdateUserById).toHaveBeenCalledWith("user-1", {
            password: "NewPass123"
        });
        expect(mockAdminSignOut).toHaveBeenCalledWith(token, "global");
    });

    test("rejects an ordinary login session", async () => {
        const token = makeToken([{ method: "password", timestamp: now() - 60 }]);

        await expect(resetPassword(token, "NewPass123"))
            .rejects.toMatchObject({ statusCode: 403 });
        expect(mockUpdateUserById).not.toHaveBeenCalled();
    });

    test("rejects an emailed session from before the reset was requested", async () => {
        const token = makeToken([{ method: "otp", timestamp: now() - 2 * 60 * 60 }]);

        await expect(resetPassword(token, "NewPass123"))
            .rejects.toMatchObject({ statusCode: 403 });
        expect(mockUpdateUserById).not.toHaveBeenCalled();
    });

    test("the link works for 10 minutes only", async () => {
        const token = makeToken([{ method: "otp", timestamp: now() }]);

        mockGetUser.mockResolvedValue(userAskedAt(9.9));
        await expect(resetPassword(token, "NewPass123")).resolves.toHaveProperty("message");

        mockUpdateUserById.mockClear();
        for (const minutes of [10.1, null]) {
            mockGetUser.mockResolvedValue(userAskedAt(minutes));
            await expect(resetPassword(token, "NewPass123"))
                .rejects.toMatchObject({ statusCode: 401, message: expect.stringMatching(/expired/) });
        }
        expect(mockUpdateUserById).not.toHaveBeenCalled();
    });

    test("rejects an invalid or expired token", async () => {
        mockGetUser.mockResolvedValue({ data: { user: null }, error: { message: "bad jwt" } });

        await expect(resetPassword(makeToken([]), "NewPass123"))
            .rejects.toMatchObject({ statusCode: 401 });
    });

    test("rejects a missing token", async () => {
        await expect(resetPassword(null, "NewPass123"))
            .rejects.toMatchObject({ statusCode: 401 });
    });

    test("rejects reusing the current password", async () => {
        mockSignInWithPassword.mockResolvedValue({
            data: { session: { access_token: "throwaway" } },
            error: null
        });

        const token = makeToken([{ method: "otp", timestamp: now() }]);

        await expect(resetPassword(token, "NewPass123"))
            .rejects.toThrow("must be different");
        expect(mockSignInWithPassword).toHaveBeenCalledWith({ email: "user@example.com", password: "NewPass123" });
        expect(mockAdminSignOut).toHaveBeenCalledWith("throwaway", "local");
        expect(mockUpdateUserById).not.toHaveBeenCalled();
    });

    test("changes nothing when the current password can't be checked", async () => {
        const quiet = jest.spyOn(console, "error").mockImplementation(() => {});
        const token = makeToken([{ method: "otp", timestamp: now() }]);

        mockSignInWithPassword.mockResolvedValue({ data: {}, error: { status: 429 } });
        await expect(resetPassword(token, "NewPass123")).rejects.toMatchObject({ statusCode: 429 });
        mockSignInWithPassword.mockResolvedValue({ data: {}, error: { status: 500 } });
        await expect(resetPassword(token, "NewPass123")).rejects.toMatchObject({ statusCode: 500 });
        expect(mockUpdateUserById).not.toHaveBeenCalled();
        quiet.mockRestore();
    });
});

describe("Login error mapping", () => {
    test("tells unverified users to confirm their email", async () => {
        mockSignInWithPassword.mockResolvedValue({
            data: { user: null, session: null },
            error: { code: "email_not_confirmed", message: "Email not confirmed" }
        });

        await expect(
            loginCustomer({ email: "a@example.com", password: "x", expectedRole: "customer" })
        ).rejects.toMatchObject({ statusCode: 403 });
    });
});
