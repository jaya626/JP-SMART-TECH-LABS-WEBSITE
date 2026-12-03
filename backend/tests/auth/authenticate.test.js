
const express = require("express");
const request = require("supertest");

// Mock Supabase before importing the middleware
jest.mock("../../src/database/supabase", () => ({
    supabaseAdmin: {
        auth: {
            getUser: jest.fn()
        }
    },

    // Mock the user-specific Supabase client
    createSupabaseUserClient: jest.fn(() => ({}))
}));

const {
    supabaseAdmin,
    createSupabaseUserClient
} = require("../../src/database/supabase");

const authenticate = require("../../src/middleware/authenticate");

const app = express();

// ==========================================
// TEST EXPRESS APPLICATION
// ==========================================

app.get("/protected", authenticate, (req, res) => {
    res.status(200).json({
        success: true,
        user: req.user
    });
});

// Test error handler
app.use((error, req, res, next) => {
    res.status(error.statusCode || 500).json({
        success: false,
        message: error.message
    });
});

// ==========================================
// RESET MOCKS BEFORE EVERY TEST
// ==========================================

beforeEach(() => {
    jest.clearAllMocks();

    createSupabaseUserClient.mockReturnValue({});
});

// ==========================================
// AUTHENTICATION TESTS
// ==========================================

describe("Authentication Middleware", () => {

    test("should reject requests without an authorization header", async () => {
        const response = await request(app)
            .get("/protected");

        expect(response.statusCode).toBe(401);
        expect(response.body.success).toBe(false);

        expect(supabaseAdmin.auth.getUser)
            .not.toHaveBeenCalled();
    });

    test("should reject an invalid authorization scheme", async () => {
        const response = await request(app)
            .get("/protected")
            .set("Authorization", "Basic invalid-token");

        expect(response.statusCode).toBe(401);

        expect(supabaseAdmin.auth.getUser)
            .not.toHaveBeenCalled();
    });

    test("should reject an empty bearer token", async () => {
        const response = await request(app)
            .get("/protected")
            .set("Authorization", "Bearer ");

        expect(response.statusCode).toBe(401);

        expect(supabaseAdmin.auth.getUser)
            .not.toHaveBeenCalled();
    });

    test("should accept a valid Supabase access token", async () => {
        supabaseAdmin.auth.getUser.mockResolvedValue({
            data: {
                user: {
                    id: "user-123",
                    email: "customer@example.com"
                }
            },
            error: null
        });

        const response = await request(app)
            .get("/protected")
            .set("Authorization", "Bearer valid-token");

        expect(response.statusCode).toBe(200);
        expect(response.body.success).toBe(true);

        expect(response.body.user).toEqual({
            id: "user-123",
            email: "customer@example.com"
        });

        expect(supabaseAdmin.auth.getUser)
            .toHaveBeenCalledWith("valid-token");

        expect(createSupabaseUserClient)
            .toHaveBeenCalledWith("valid-token");
    });

    test("should reject an invalid or expired token", async () => {
        supabaseAdmin.auth.getUser.mockResolvedValue({
            data: {
                user: null
            },
            error: {
                message: "Invalid token"
            }
        });

        const response = await request(app)
            .get("/protected")
            .set("Authorization", "Bearer expired-token");

        expect(response.statusCode).toBe(401);
        expect(response.body.success).toBe(false);

        expect(createSupabaseUserClient)
            .not.toHaveBeenCalled();
    });

    test("should handle a Supabase verification failure", async () => {
        supabaseAdmin.auth.getUser.mockRejectedValue(
            new Error("Supabase connection failed")
        );

        const response = await request(app)
            .get("/protected")
            .set("Authorization", "Bearer valid-token");

        expect(response.statusCode).toBe(500);
        expect(response.body.success).toBe(false);
    });
});
