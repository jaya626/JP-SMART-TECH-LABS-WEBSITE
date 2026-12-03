
const express = require("express");
const request = require("supertest");

const mockMaybeSingle = jest.fn();

jest.mock("../../src/database/supabase", () => ({
    supabaseAdmin: {
        from: jest.fn(() => ({
            select: jest.fn(() => ({
                eq: jest.fn(() => ({
                    maybeSingle: mockMaybeSingle
                }))
            }))
        }))
    }
}));

const authorize = require("../../src/middleware/authorize");
const { supabaseAdmin } = require("../../src/database/supabase");

const app = express();

// Simulate an already authenticated user.
// Authentication is tested separately in authenticate.test.js.
app.use((req, res, next) => {
    req.user = {
        id: "user-123",
        email: "customer@example.com"
    };
    next();
});

app.get(
    "/admin",
    authorize("admin"),
    (req, res) => {
        res.status(200).json({
            success: true,
            user: req.user
        });
    }
);

// Error handler
app.use((error, req, res, next) => {
    res.status(error.statusCode || 500).json({
        success: false,
        message: error.message
    });
});

beforeEach(() => {
    jest.clearAllMocks();
});

// ==========================================
// AUTHORIZATION TESTS
// ==========================================

describe("Authorization Middleware", () => {

    test("should allow an admin with an active account", async () => {
        mockMaybeSingle.mockResolvedValue({
            data: {
                role: "admin",
                is_active: true
            },
            error: null
        });

        const response = await request(app).get("/admin");

        expect(response.statusCode).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.user.role).toBe("admin");

        expect(supabaseAdmin.from).toHaveBeenCalledWith("profiles");
    });

    test("should reject a customer accessing an admin route", async () => {
        mockMaybeSingle.mockResolvedValue({
            data: {
                role: "customer",
                is_active: true
            },
            error: null
        });

        const response = await request(app).get("/admin");

        expect(response.statusCode).toBe(403);
        expect(response.body.success).toBe(false);
    });

    test("should reject an inactive account", async () => {
        mockMaybeSingle.mockResolvedValue({
            data: {
                role: "admin",
                is_active: false
            },
            error: null
        });

        const response = await request(app).get("/admin");

        expect(response.statusCode).toBe(403);
    });

    test("should reject a user without a profile", async () => {
        mockMaybeSingle.mockResolvedValue({
            data: null,
            error: null
        });

        const response = await request(app).get("/admin");

        expect(response.statusCode).toBe(403);
    });

    test("should handle database verification errors", async () => {
        mockMaybeSingle.mockResolvedValue({
            data: null,
            error: {
                message: "Database connection failed"
            }
        });

        const response = await request(app).get("/admin");

        expect(response.statusCode).toBe(500);
        expect(response.body.success).toBe(false);
    });
});
