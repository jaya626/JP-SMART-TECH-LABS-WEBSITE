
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

beforeEach(() => {
    jest.clearAllMocks();
    mockGetUser.mockResolvedValue({ data: { user: { id: "user-1" } }, error: null });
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
    test("updates the password with a recent recovery session", async () => {
        const token = makeToken([{ method: "recovery", timestamp: now() - 60 }]);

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

    test("rejects an old recovery session", async () => {
        const token = makeToken([{ method: "recovery", timestamp: now() - 2 * 60 * 60 }]);

        await expect(resetPassword(token, "NewPass123"))
            .rejects.toMatchObject({ statusCode: 403 });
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
        mockUpdateUserById.mockResolvedValue({
            error: { code: "same_password", message: "same" }
        });

        const token = makeToken([{ method: "recovery", timestamp: now() }]);

        await expect(resetPassword(token, "NewPass123"))
            .rejects.toThrow("must be different");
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
