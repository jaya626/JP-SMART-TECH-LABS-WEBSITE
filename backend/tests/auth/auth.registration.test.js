// Registration, email verification and resend-verification with
// Resend configured (the production path).

const mockLookup = jest.fn();
const mockUpdateEq = jest.fn();
const mockGenerateLink = jest.fn();
const mockGetUserById = jest.fn();
const mockDeleteUser = jest.fn();
const mockAdminSignOut = jest.fn();
const mockVerifyOtp = jest.fn();
const mockSignIn = jest.fn();

jest.mock("../../src/database/supabase", () => ({
    supabaseAdmin: {
        from: jest.fn(() => ({
            select: jest.fn(() => ({
                eq: jest.fn(() => ({ maybeSingle: mockLookup }))
            })),
            update: jest.fn(() => ({ eq: mockUpdateEq }))
        })),
        auth: {
            admin: {
                generateLink: mockGenerateLink,
                getUserById: mockGetUserById,
                deleteUser: mockDeleteUser,
                signOut: mockAdminSignOut
            }
        }
    },
    createSupabaseAuthClient: jest.fn(() => ({
        auth: { verifyOtp: mockVerifyOtp, signInWithPassword: mockSignIn }
    }))
}));

jest.mock("../../src/services/email.service", () => ({
    isEmailConfigured: jest.fn(() => true),
    sendVerificationEmail: jest.fn(),
    sendWelcomeEmail: jest.fn()
}));

const emailService = require("../../src/services/email.service");
const {
    registerCustomer,
    verifyEmail,
    resendVerification
} = require("../../src/modules/auth/auth.service");

const NEW_CUSTOMER = {
    fullName: "Asha Kumar",
    email: "asha@example.com",
    phone: "+919876543210",
    password: "SecurePass123"
};

beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, "error").mockImplementation(() => {});

    emailService.isEmailConfigured.mockReturnValue(true);
    emailService.sendVerificationEmail.mockResolvedValue({ id: "email-1" });
    emailService.sendWelcomeEmail.mockResolvedValue({ id: "email-2" });

    mockLookup.mockResolvedValue({ data: null, error: null });
    mockUpdateEq.mockResolvedValue({ error: null });
    mockDeleteUser.mockResolvedValue({ error: null });
    mockAdminSignOut.mockResolvedValue({ error: null });
    mockSignIn.mockResolvedValue({
        data: {},
        error: { code: "invalid_credentials", message: "Invalid login credentials" }
    });
    mockGenerateLink.mockResolvedValue({
        data: {
            user: { id: "user-1", email: "asha@example.com" },
            properties: { hashed_token: "hash-abc", verification_type: "signup" }
        },
        error: null
    });
});

afterEach(() => {
    console.error.mockRestore();
});

// ==========================================
// REGISTRATION
// ==========================================

describe("registerCustomer (Resend)", () => {
    test("creates the account and emails a verification link", async () => {
        const result = await registerCustomer(NEW_CUSTOMER);

        expect(mockGenerateLink).toHaveBeenCalledWith({
            type: "signup",
            email: "asha@example.com",
            password: "SecurePass123",
            options: { data: { full_name: "Asha Kumar", phone: "+919876543210" } }
        });

        expect(emailService.sendVerificationEmail).toHaveBeenCalledWith({
            to: "asha@example.com",
            fullName: "Asha Kumar",
            tokenHash: "hash-abc",
            type: "signup"
        });

        expect(result).toEqual({
            user: { id: "user-1", email: "asha@example.com" },
            session: null,
            verificationRequired: true,
            message: expect.stringContaining("verification link")
        });

        // The password never leaves the service.
        expect(JSON.stringify(result)).not.toContain("SecurePass123");
    });

    test("refuses an email that already has a verified account", async () => {
        mockLookup.mockResolvedValue({ data: { id: "user-9" }, error: null });
        mockGetUserById.mockResolvedValue({
            data: { user: { id: "user-9", email_confirmed_at: "2026-01-01T00:00:00Z" } },
            error: null
        });

        await expect(registerCustomer(NEW_CUSTOMER)).rejects.toMatchObject({
            statusCode: 409,
            details: { code: "EMAIL_EXISTS" }
        });

        expect(mockGenerateLink).not.toHaveBeenCalled();
    });

    test("refuses a pending email with a different password, without touching it", async () => {
        mockLookup.mockResolvedValue({ data: { id: "user-9" }, error: null });
        mockGetUserById.mockResolvedValue({
            data: { user: { id: "user-9", email_confirmed_at: null } },
            error: null
        });

        await expect(registerCustomer(NEW_CUSTOMER)).rejects.toMatchObject({
            statusCode: 409,
            details: { code: "EMAIL_NOT_VERIFIED" }
        });

        // A new signup link would replace the pending account's password.
        expect(mockGenerateLink).not.toHaveBeenCalled();
    });

    test("re-sends the link when a pending email signs up with the same password", async () => {
        mockLookup.mockResolvedValue({ data: { id: "user-9" }, error: null });
        mockGetUserById.mockResolvedValue({
            data: { user: { id: "user-9", email_confirmed_at: null } },
            error: null
        });
        mockSignIn.mockResolvedValue({
            data: {},
            error: { code: "email_not_confirmed", message: "Email not confirmed" }
        });

        const result = await registerCustomer(NEW_CUSTOMER);

        expect(result.verificationRequired).toBe(true);
        expect(mockGenerateLink).toHaveBeenCalledWith({
            type: "signup",
            email: "asha@example.com",
            password: "SecurePass123"
        });
        expect(emailService.sendVerificationEmail).toHaveBeenCalledTimes(1);
        expect(mockDeleteUser).not.toHaveBeenCalled();
    });

    test("removes the new account when the email cannot be sent", async () => {
        emailService.sendVerificationEmail.mockRejectedValue(
            Object.assign(new Error("rejected"), { details: { reason: "sender_not_allowed" } })
        );

        // Not the customer's fault, so the message doesn't blame their address.
        await expect(registerCustomer(NEW_CUSTOMER)).rejects.toMatchObject({
            statusCode: 503,
            details: { code: "EMAIL_SERVICE_UNAVAILABLE" }
        });

        expect(mockDeleteUser).toHaveBeenCalledWith("user-1");
    });

    test("asks the customer to check an address Resend calls invalid", async () => {
        emailService.sendVerificationEmail.mockRejectedValue(
            Object.assign(new Error("rejected"), { details: { reason: "invalid_recipient" } })
        );

        await expect(registerCustomer(NEW_CUSTOMER)).rejects.toMatchObject({
            statusCode: 400,
            details: { code: "EMAIL_UNDELIVERABLE" }
        });

        expect(mockDeleteUser).toHaveBeenCalledWith("user-1");
    });

    test("removes the new account when the profile cannot be saved", async () => {
        mockUpdateEq.mockResolvedValue({ error: { code: "42501", message: "denied" } });

        await expect(registerCustomer(NEW_CUSTOMER)).rejects.toMatchObject({
            statusCode: 500
        });

        expect(mockDeleteUser).toHaveBeenCalledWith("user-1");
        expect(emailService.sendVerificationEmail).not.toHaveBeenCalled();
    });

    test("maps Supabase's weak-password error to 400", async () => {
        mockGenerateLink.mockResolvedValue({
            data: null,
            error: { code: "weak_password", message: "weak" }
        });

        await expect(registerCustomer(NEW_CUSTOMER)).rejects.toMatchObject({
            statusCode: 400
        });
    });
});

// ==========================================
// VERIFY EMAIL
// ==========================================

describe("verifyEmail", () => {
    test("signs the customer in and sends the welcome email", async () => {
        mockVerifyOtp.mockResolvedValue({
            data: {
                user: { id: "user-1", email: "asha@example.com" },
                session: { access_token: "a", refresh_token: "r" }
            },
            error: null
        });
        mockLookup.mockResolvedValue({
            data: {
                id: "user-1",
                full_name: "Asha Kumar",
                email: "asha@example.com",
                role: "customer",
                is_active: true
            },
            error: null
        });

        const result = await verifyEmail({ tokenHash: "hash-abc" });

        expect(mockVerifyOtp).toHaveBeenCalledWith({
            token_hash: "hash-abc",
            type: "email"
        });
        expect(result.session.access_token).toBe("a");
        expect(result.profile.role).toBe("customer");
        expect(emailService.sendWelcomeEmail).toHaveBeenCalledWith({
            to: "asha@example.com",
            fullName: "Asha Kumar",
            userId: "user-1"
        });
    });

    test("still succeeds when the welcome email fails", async () => {
        emailService.sendWelcomeEmail.mockRejectedValue(new Error("down"));
        mockVerifyOtp.mockResolvedValue({
            data: {
                user: { id: "user-1", email: "asha@example.com" },
                session: { access_token: "a", refresh_token: "r" }
            },
            error: null
        });
        mockLookup.mockResolvedValue({
            data: { id: "user-1", full_name: "Asha", email: "asha@example.com", role: "customer", is_active: true },
            error: null
        });

        await expect(verifyEmail({ tokenHash: "hash-abc" })).resolves.toHaveProperty("session");
    });

    test("rejects an expired or used link", async () => {
        mockVerifyOtp.mockResolvedValue({
            data: { user: null, session: null },
            error: { code: "otp_expired", message: "expired" }
        });

        await expect(verifyEmail({ tokenHash: "old" })).rejects.toMatchObject({
            statusCode: 400
        });
        expect(emailService.sendWelcomeEmail).not.toHaveBeenCalled();
    });
});

// ==========================================
// RESEND VERIFICATION
// ==========================================

describe("resendVerification", () => {
    const details = { email: "asha@example.com", password: "SecurePass123" };

    test.each([
        ["an unknown email or wrong password", "invalid_credentials"],
        ["an already verified account", undefined]
    ])("sends nothing for %s", async (_label, code) => {
        mockSignIn.mockResolvedValue(
            code ? { data: {}, error: { code } } : { data: { user: {}, session: {} }, error: null }
        );

        const result = await resendVerification(details);

        expect(result.message).toMatch(/If these details match/);
        expect(mockGenerateLink).not.toHaveBeenCalled();
        expect(emailService.sendVerificationEmail).not.toHaveBeenCalled();
    });

    test("emails a fresh signup link when the password proves ownership", async () => {
        mockSignIn.mockResolvedValue({
            data: {},
            error: { code: "email_not_confirmed", message: "Email not confirmed" }
        });
        mockGenerateLink.mockResolvedValue({
            data: {
                user: { user_metadata: { full_name: "Asha Kumar" } },
                properties: { hashed_token: "hash-new" }
            },
            error: null
        });

        const result = await resendVerification(details);

        // A signup link with the same password, never a magic link:
        // Supabase clears the password of accounts confirmed by magic link.
        expect(mockGenerateLink).toHaveBeenCalledWith({
            type: "signup",
            email: "asha@example.com",
            password: "SecurePass123"
        });
        expect(emailService.sendVerificationEmail).toHaveBeenCalledWith({
            to: "asha@example.com",
            fullName: "Asha Kumar",
            tokenHash: "hash-new",
            type: "signup"
        });
        expect(result.message).toMatch(/If these details match/);
    });

    test("surfaces Supabase rate limiting", async () => {
        mockSignIn.mockResolvedValue({
            data: {},
            error: { code: "over_request_rate_limit", status: 429 }
        });

        await expect(resendVerification(details)).rejects.toMatchObject({ statusCode: 429 });
    });
});
