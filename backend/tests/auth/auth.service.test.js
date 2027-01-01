
const mockSignUp = jest.fn();
const mockSignInWithPassword = jest.fn();
const mockRefreshSession = jest.fn();
const mockAdminSignOut = jest.fn();
const mockMaybeSingle = jest.fn();
const mockUpdateEq = jest.fn();

jest.mock("../../src/database/supabase", () => ({
    supabaseAdmin: {
        from: jest.fn(() => ({
            select: jest.fn(() => ({
                eq: jest.fn(() => ({
                    maybeSingle: mockMaybeSingle
                }))
            })),
            update: jest.fn(() => ({
                eq: mockUpdateEq
            }))
        })),
        auth: {
            admin: {
                signOut: mockAdminSignOut
            }
        }
    },

    createSupabaseAuthClient: jest.fn(() => ({
        auth: {
            signUp: mockSignUp,
            signInWithPassword: mockSignInWithPassword,
            refreshSession: mockRefreshSession
        }
    }))
}));

// These tests cover the fallback path where Supabase sends the
// verification email (Resend not configured). The Resend path is
// covered in auth.registration.test.js.
jest.mock("../../src/services/email.service", () => ({
    isEmailConfigured: jest.fn(() => false),
    sendVerificationEmail: jest.fn(),
    sendWelcomeEmail: jest.fn()
}));

const {
    registerCustomer,
    loginCustomer,
    logoutCustomer,
    getCurrentCustomer,
    refreshCustomerSession
} = require("../../src/modules/auth/auth.service");

beforeEach(() => {
    jest.clearAllMocks();
});

// ==========================================
// REGISTRATION TESTS
// ==========================================

describe("Customer Registration Service", () => {
    test("should register a customer successfully", async () => {
        mockSignUp.mockResolvedValue({
            data: {
                user: {
                    id: "user-123",
                    email: "test@example.com"
                },
                session: null
            },
            error: null
        });

        mockUpdateEq.mockResolvedValue({
            error: null
        });

        const result = await registerCustomer({
            fullName: "Test Customer",
            email: "test@example.com",
            phone: "+919876543210",
            password: "SecurePass123"
        });

        expect(result.user.id).toBe("user-123");
        expect(result.session).toBeNull();
        expect(result.message).toContain("verify your email");

        expect(mockSignUp).toHaveBeenCalledWith({
            email: "test@example.com",
            password: "SecurePass123",
            options: {
                data: {
                    full_name: "Test Customer",
                    phone: "+919876543210"
                }
            }
        });
    });

    test("should reject registration when Supabase returns an error", async () => {
        mockSignUp.mockResolvedValue({
            data: {
                user: null,
                session: null
            },
            error: {
                message: "Email already registered"
            }
        });

        await expect(
            registerCustomer({
                fullName: "Test Customer",
                email: "test@example.com",
                phone: "+919876543210",
                password: "SecurePass123"
            })
        ).rejects.toThrow("Customer registration failed");
    });
});

// ==========================================
// LOGIN TESTS
// ==========================================

describe("Customer and Seller Login Service", () => {
    test("should login a customer successfully", async () => {
        mockSignInWithPassword.mockResolvedValue({
            data: {
                user: {
                    id: "user-123",
                    email: "test@example.com"
                },
                session: {
                    access_token: "test-token"
                }
            },
            error: null
        });

        mockMaybeSingle.mockResolvedValue({
            data: {
                id: "user-123",
                email: "test@example.com",
                role: "customer",
                is_active: true
            },
            error: null
        });

        const result = await loginCustomer({
            email: "test@example.com",
            password: "SecurePass123",
            expectedRole: "customer"
        });

        expect(result.user.id).toBe("user-123");
        expect(result.profile.role).toBe("customer");
        expect(result.session.access_token).toBe("test-token");
    });

    test("should reject invalid login credentials", async () => {
        mockSignInWithPassword.mockResolvedValue({
            data: {
                user: null,
                session: null
            },
            error: {
                message: "Invalid credentials"
            }
        });

        await expect(
            loginCustomer({
                email: "test@example.com",
                password: "WrongPassword"
            })
        ).rejects.toThrow("Invalid email or password");
    });

    test("should reject a customer attempting seller login", async () => {
        mockSignInWithPassword.mockResolvedValue({
            data: {
                user: {
                    id: "user-123",
                    email: "test@example.com"
                },
                session: {
                    access_token: "test-token"
                }
            },
            error: null
        });

        mockMaybeSingle.mockResolvedValue({
            data: {
                id: "user-123",
                role: "customer",
                is_active: true
            },
            error: null
        });

        mockAdminSignOut.mockResolvedValue({
            error: null
        });

        await expect(
            loginCustomer({
                email: "test@example.com",
                password: "SecurePass123",
                expectedRole: "seller"
            })
        ).rejects.toThrow("cannot access the selected login portal");

        expect(mockAdminSignOut).toHaveBeenCalledWith(
            "test-token",
            "local"
        );
    });

    test("should reject an inactive account during login", async () => {
        mockSignInWithPassword.mockResolvedValue({
            data: {
                user: {
                    id: "user-123"
                },
                session: {
                    access_token: "test-token"
                }
            },
            error: null
        });

        mockMaybeSingle.mockResolvedValue({
            data: {
                id: "user-123",
                role: "customer",
                is_active: false
            },
            error: null
        });

        mockAdminSignOut.mockResolvedValue({
            error: null
        });

        await expect(
            loginCustomer({
                email: "test@example.com",
                password: "SecurePass123"
            })
        ).rejects.toThrow("Account is inactive or unavailable");
    });
});

// ==========================================
// LOGOUT TESTS
// ==========================================

describe("Customer Logout Service", () => {
    test("should logout the current session successfully", async () => {
        mockAdminSignOut.mockResolvedValue({
            error: null
        });

        const result = await logoutCustomer("test-token");

        expect(result.message).toBe("Logout successful");

        expect(mockAdminSignOut).toHaveBeenCalledWith(
            "test-token",
            "local"
        );
    });

    test("should handle logout failure", async () => {
        mockAdminSignOut.mockResolvedValue({
            error: {
                message: "Logout failed"
            }
        });

        await expect(
            logoutCustomer("test-token")
        ).rejects.toThrow("Unable to sign out");
    });
});

// ==========================================
// PROFILE TESTS
// ==========================================

describe("Get Current Customer Service", () => {
    test("should return an active customer profile", async () => {
        mockMaybeSingle.mockResolvedValue({
            data: {
                id: "user-123",
                full_name: "Test Customer",
                email: "test@example.com",
                role: "customer",
                is_active: true
            },
            error: null
        });

        const result = await getCurrentCustomer("user-123");

        expect(result.id).toBe("user-123");
        expect(result.role).toBe("customer");
        expect(result.is_active).toBe(true);
    });

    test("should reject a missing or inactive profile", async () => {
        mockMaybeSingle.mockResolvedValue({
            data: null,
            error: null
        });

        await expect(
            getCurrentCustomer("user-123")
        ).rejects.toThrow("Account is inactive or unavailable");
    });

    test("should handle profile database errors", async () => {
        mockMaybeSingle.mockResolvedValue({
            data: null,
            error: {
                message: "Database unavailable"
            }
        });

        await expect(
            getCurrentCustomer("user-123")
        ).rejects.toThrow("Unable to retrieve user profile");
    });
});

// ==========================================
// SESSION REFRESH TESTS
// ==========================================

describe("Customer Session Refresh Service", () => {
    test("should refresh an active customer's session", async () => {
        mockRefreshSession.mockResolvedValue({
            data: {
                user: {
                    id: "user-123",
                    email: "test@example.com"
                },
                session: {
                    access_token: "new-access-token",
                    refresh_token: "new-refresh-token"
                }
            },
            error: null
        });

        mockMaybeSingle.mockResolvedValue({
            data: {
                id: "user-123",
                role: "customer",
                is_active: true
            },
            error: null
        });

        const result = await refreshCustomerSession("old-refresh-token");

        expect(result.session.access_token).toBe("new-access-token");
        expect(result.profile.role).toBe("customer");
    });

    test("should reject an invalid refresh token", async () => {
        mockRefreshSession.mockResolvedValue({
            data: {
                user: null,
                session: null
            },
            error: {
                message: "Invalid refresh token"
            }
        });

        await expect(
            refreshCustomerSession("invalid-token")
        ).rejects.toThrow("Invalid or expired refresh token");
    });

    test("keeps the session when Supabase can't be reached", async () => {
        for (const error of [{ name: "AuthRetryableFetchError", status: 0 }, { status: 429 }, { status: 502 }]) {
            mockRefreshSession.mockResolvedValue({ data: { user: null, session: null }, error });
            await expect(refreshCustomerSession("token")).rejects.toMatchObject({ statusCode: 503 });
        }
    });

    test("should reject a missing refresh token", async () => {
        await expect(
            refreshCustomerSession("")
        ).rejects.toThrow("Refresh token is required");
    });
});
