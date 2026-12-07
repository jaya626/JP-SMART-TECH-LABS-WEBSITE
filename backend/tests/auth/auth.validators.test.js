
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
    const validRegistrationData = {
        fullName: "Madhan Raj",
        email: "madhan@example.com",
        phone: "+919876543210",
        password: "SecurePass123",
        confirmPassword: "SecurePass123"
    };

    test("should accept valid registration data", async () => {
        const response = await request(app)
            .post("/register")
            .send(validRegistrationData);

        expect(response.statusCode).toBe(200);
        expect(response.body.success).toBe(true);
    });

    test("should reject an invalid email", async () => {
        const response = await request(app)
            .post("/register")
            .send({
                ...validRegistrationData,
                email: "invalid-email"
            });

        expect(response.statusCode).toBe(400);
        expect(response.body.success).toBe(false);
    });

    test("should reject a password shorter than 8 characters", async () => {
        const response = await request(app)
            .post("/register")
            .send({
                ...validRegistrationData,
                password: "123",
                confirmPassword: "123"
            });

        expect(response.statusCode).toBe(400);
    });

    test("should reject a password without an uppercase letter", async () => {
        const response = await request(app)
            .post("/register")
            .send({
                ...validRegistrationData,
                password: "securepass123",
                confirmPassword: "securepass123"
            });

        expect(response.statusCode).toBe(400);
    });

    test("should reject a password without a number", async () => {
        const response = await request(app)
            .post("/register")
            .send({
                ...validRegistrationData,
                password: "SecurePassword",
                confirmPassword: "SecurePassword"
            });

        expect(response.statusCode).toBe(400);
    });

    test("should reject mismatched passwords", async () => {
        const response = await request(app)
            .post("/register")
            .send({
                ...validRegistrationData,
                confirmPassword: "DifferentPass123"
            });

        expect(response.statusCode).toBe(400);
    });

    test("should reject an invalid phone number", async () => {
        const response = await request(app)
            .post("/register")
            .send({
                ...validRegistrationData,
                phone: "123"
            });

        expect(response.statusCode).toBe(400);
    });

    test("should reject a missing phone number", async () => {
        const { phone, ...data } = validRegistrationData;

        const response = await request(app)
            .post("/register")
            .send(data);

        expect(response.statusCode).toBe(400);
    });
});

// ==========================================
// LOGIN VALIDATION TESTS
// ==========================================

describe("Login Validation", () => {
    const validLoginData = {
        email: "madhan@example.com",
        password: "SecurePass123",
        accountType: "customer"
    };

    test("should accept valid customer login data", async () => {
        const response = await request(app)
            .post("/login")
            .send(validLoginData);

        expect(response.statusCode).toBe(200);
        expect(response.body.success).toBe(true);
    });

    test("should accept valid seller login data", async () => {
        const response = await request(app)
            .post("/login")
            .send({
                ...validLoginData,
                accountType: "seller"
            });

        expect(response.statusCode).toBe(200);
    });

    test("should reject an invalid email", async () => {
        const response = await request(app)
            .post("/login")
            .send({
                ...validLoginData,
                email: "invalid-email"
            });

        expect(response.statusCode).toBe(400);
    });

    test("should reject an empty password", async () => {
        const response = await request(app)
            .post("/login")
            .send({
                ...validLoginData,
                password: ""
            });

        expect(response.statusCode).toBe(400);
    });

    test("should reject an invalid account type", async () => {
        const response = await request(app)
            .post("/login")
            .send({
                ...validLoginData,
                accountType: "admin"
            });

        expect(response.statusCode).toBe(400);
    });

    test("should reject a missing account type", async () => {
        const { accountType, ...data } = validLoginData;

        const response = await request(app)
            .post("/login")
            .send(data);

        expect(response.statusCode).toBe(400);
    });
});
