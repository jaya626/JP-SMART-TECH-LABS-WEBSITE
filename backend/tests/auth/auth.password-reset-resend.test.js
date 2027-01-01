// Password reset through Resend: the emailed link carries a one-time token
// that the reset endpoint exchanges for a recovery session.

const mockGenerateLink = jest.fn();
const mockVerifyOtp = jest.fn();
const mockSignInWithPassword = jest.fn();
const mockGetUser = jest.fn();
const mockUpdateUserById = jest.fn();
const mockAdminSignOut = jest.fn();

jest.mock("../../src/database/supabase", () => ({
    supabaseAdmin: {
        auth: {
            getUser: mockGetUser,
            admin: {
                generateLink: mockGenerateLink,
                updateUserById: mockUpdateUserById,
                signOut: mockAdminSignOut
            }
        }
    },
    createSupabaseAuthClient: jest.fn(() => ({
        auth: { verifyOtp: mockVerifyOtp, signInWithPassword: mockSignInWithPassword }
    }))
}));

jest.mock("../../src/services/email.service", () => ({
    isEmailConfigured: jest.fn(() => true),
    sendVerificationEmail: jest.fn(),
    sendPasswordResetEmail: jest.fn(),
    sendWelcomeEmail: jest.fn()
}));

const emailService = require("../../src/services/email.service");

let service;
const load = () => {
    // Fresh module: the per-email cooldown lives in module memory.
    jest.isolateModules(() => {
        service = require("../../src/modules/auth/auth.service");
    });
    return service;
};

const recoveryToken = () => {
    const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
    const now = Math.floor(Date.now() / 1000);
    return `${encode({ alg: "HS256" })}.${encode({ sub: "user-1", amr: [{ method: "otp", timestamp: now }] })}.sig`;
};

beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, "error").mockImplementation(() => {});
    emailService.sendPasswordResetEmail.mockResolvedValue({ id: "e" });
    mockGetUser.mockResolvedValue({
        data: { user: { id: "user-1", email: "asha@example.com", recovery_sent_at: new Date().toISOString() } },
        error: null
    });
    mockSignInWithPassword.mockResolvedValue({ data: {}, error: { code: "invalid_credentials", status: 400 } });
    mockUpdateUserById.mockResolvedValue({ data: {}, error: null });
    mockAdminSignOut.mockResolvedValue({ error: null });
});

afterEach(() => console.error.mockRestore());

describe("requestPasswordReset (Resend)", () => {
    test("emails a reset link for an existing account", async () => {
        mockGenerateLink.mockResolvedValue({
            data: { user: { user_metadata: { full_name: "Asha Kumar" } }, properties: { hashed_token: "hash-r" } },
            error: null
        });

        const result = await load().requestPasswordReset("asha@example.com");

        expect(mockGenerateLink).toHaveBeenCalledWith({ type: "recovery", email: "asha@example.com" });
        expect(emailService.sendPasswordResetEmail).toHaveBeenCalledWith({
            to: "asha@example.com",
            fullName: "Asha Kumar",
            tokenHash: "hash-r",
            validMinutes: 10
        });
        expect(result.message).toMatch(/If an account exists/);
    });

    test("gives the same answer for an unknown email and sends nothing", async () => {
        mockGenerateLink.mockResolvedValue({ data: null, error: { code: "user_not_found", status: 404 } });

        const result = await load().requestPasswordReset("nobody@example.com");

        expect(result.message).toMatch(/If an account exists/);
        expect(emailService.sendPasswordResetEmail).not.toHaveBeenCalled();
    });

    test("sends at most one email per address per minute", async () => {
        mockGenerateLink.mockResolvedValue({
            data: { user: {}, properties: { hashed_token: "hash-r" } },
            error: null
        });
        const fresh = load();

        await fresh.requestPasswordReset("asha@example.com");
        await fresh.requestPasswordReset("asha@example.com");

        expect(emailService.sendPasswordResetEmail).toHaveBeenCalledTimes(1);
    });

    test("an email delivery failure doesn't reveal the account", async () => {
        mockGenerateLink.mockResolvedValue({
            data: { user: {}, properties: { hashed_token: "hash-r" } },
            error: null
        });
        emailService.sendPasswordResetEmail.mockRejectedValue(new Error("down"));

        await expect(load().requestPasswordReset("asha@example.com")).resolves.toHaveProperty("message");
    });
});

describe("resetPassword with the emailed token", () => {
    test("exchanges the token and sets the new password", async () => {
        const token = recoveryToken();
        mockVerifyOtp.mockResolvedValue({ data: { session: { access_token: token } }, error: null });

        const result = await load().resetPassword(null, "NewPass123", "hash-r");

        expect(mockVerifyOtp).toHaveBeenCalledWith({ token_hash: "hash-r", type: "recovery" });
        expect(mockUpdateUserById).toHaveBeenCalledWith("user-1", { password: "NewPass123" });
        expect(mockAdminSignOut).toHaveBeenCalledWith(token, "global");
        expect(result.message).toMatch(/Password updated/);
    });

    test("the same link can be retried after choosing the current password", async () => {
        const token = recoveryToken();
        mockVerifyOtp.mockResolvedValueOnce({ data: { session: { access_token: token } }, error: null });
        mockVerifyOtp.mockResolvedValue({ data: {}, error: { code: "otp_expired" } });
        mockSignInWithPassword.mockResolvedValueOnce({ data: { session: { access_token: "x" } }, error: null });
        const fresh = load();

        await expect(fresh.resetPassword(null, "OldPass123", "hash-r")).rejects.toThrow("must be different");
        await expect(fresh.resetPassword(null, "NewPass123", "hash-r")).resolves.toHaveProperty("message");
        expect(mockVerifyOtp).toHaveBeenCalledTimes(1);

        // Used up once the password has changed.
        await expect(fresh.resetPassword(null, "Another123", "hash-r")).rejects.toMatchObject({ statusCode: 401 });
    });

    test("rejects a used or expired token", async () => {
        mockVerifyOtp.mockResolvedValue({ data: {}, error: { code: "otp_expired" } });

        await expect(load().resetPassword(null, "NewPass123", "old")).rejects.toMatchObject({ statusCode: 401 });
        expect(mockUpdateUserById).not.toHaveBeenCalled();
    });
});
