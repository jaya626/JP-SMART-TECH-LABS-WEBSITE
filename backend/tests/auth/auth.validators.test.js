
const express = require("express");
const request = require("supertest");

const validateRequest = require("../../src/middleware/validateRequest");

const {
    registerValidationRules,
    loginValidationRules
} = require("../../src/modules/auth/auth.validators");

// ==========================================
// TEST EXPRESS APPLICATION
// ==========================================

const app = express();

app.use(express.json());

app.post(
    "/register",
    registerValidationRules,
    validateRequest,
    (req, res) => {
        res.status(200).json({
            success: true,
            message: "Registration validation passed"
        });
    }
);

app.post(
    "/login",
    loginValidationRules,
    validateRequest,
    (req, res) => {
        res.status(200).json({
            success: true,
            message: "Login validation passed"
        });
    }
);

// ==========================================
// REGISTRATION VALIDATION TESTS
// ==========================================

describe("Registration Validation", () => {
    test("should accept valid registration data", async () => {
        const response = await request(app)
            .post("/register")
            .send({
                fullName: "Madhan Raj",
                email: "madhan@example.com",
                password: "SecurePass123",
                confirmPassword: "SecurePass123"
            });

        expect(response.statusCode).toBe(200);
        expect(response.body.success).toBe(true);
    });

    test("should reject an invalid email", async () => {
        const response = await request(app)
            .post("/register")
            .send({
                fullName: "Madhan Raj",
                email: "invalid-email",
                password: "SecurePass123",
                confirmPassword: "SecurePass123"
            });

        expect(response.statusCode).toBe(400);
        expect(response.body.success).toBe(false);
    });

    test("should reject a password shorter than 8 characters", async () => {
        const response = await request(app)
            .post("/register")
            .send({
                fullName: "Madhan Raj",
                email: "madhan@example.com",
                password: "123",
                confirmPassword: "123"
            });

        expect(response.statusCode).toBe(400);
    });

    test("should reject mismatched passwords", async () => {
        const response = await request(app)
            .post("/register")
            .send({
                fullName: "Madhan Raj",
                email: "madhan@example.com",
                password: "SecurePass123",
                confirmPassword: "DifferentPass123"
            });

        expect(response.statusCode).toBe(400);
    });
});

// ==========================================
// LOGIN VALIDATION TESTS
// ==========================================

describe("Login Validation", () => {
    test("should accept valid login data", async () => {
        const response = await request(app)
            .post("/login")
            .send({
                email: "madhan@example.com",
                password: "SecurePass123"
            });

        expect(response.statusCode).toBe(200);
        expect(response.body.success).toBe(true);
    });

    test("should reject an invalid email", async () => {
        const response = await request(app)
            .post("/login")
            .send({
                email: "invalid-email",
                password: "SecurePass123"
            });

        expect(response.statusCode).toBe(400);
    });

    test("should reject an empty password", async () => {
        const response = await request(app)
            .post("/login")
            .send({
                email: "madhan@example.com",
                password: ""
            });

        expect(response.statusCode).toBe(400);
    });
});
