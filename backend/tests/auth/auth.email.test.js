// Email delivery (Resend), templates, and the registration /
// verification input rules.

const express = require("express");
const request = require("supertest");

const env = require("../../src/config/env");
const validateRequest = require("../../src/middleware/validateRequest");
const {
    registerValidationRules,
    verifyEmailValidationRules,
    resendVerificationValidationRules,
    normalizePhone
} = require("../../src/modules/auth/auth.validators");
const templates = require("../../src/services/emailTemplates");
const emailService = require("../../src/services/email.service");

// Echoes the sanitized body so tests can see what the service would get.
const app = express();
app.use(express.json());
const echo = (req, res) => res.json({ body: req.body });
app.post("/register", registerValidationRules, validateRequest, echo);
app.post("/verify", verifyEmailValidationRules, validateRequest, echo);
app.post("/resend", resendVerificationValidationRules, validateRequest, echo);

const validRegistration = {
    fullName: "Asha Kumar",
    email: "asha@example.com",
    phone: "+919876543210",
    password: "SecurePass123",
    confirmPassword: "SecurePass123"
};

const fieldsWithErrors = (response) =>
    (response.body.errors || []).map((error) => error.field);

// ==========================================
// INPUT RULES
// ==========================================

describe("registration input rules", () => {
    test.each([
        ["98765 43210", "+919876543210"],
        ["(987) 654-3210", "+919876543210"],
        ["+91 98765 43210", "+919876543210"],
        ["+14155550123", "+14155550123"]
    ])("normalizes phone %s to %s", async (phone, expected) => {
        const response = await request(app)
            .post("/register")
            .send({ ...validRegistration, phone });

        expect(response.status).toBe(200);
        expect(response.body.body.phone).toBe(expected);
    });

    test("normalizePhone leaves non-Indian numbers alone", () => {
        expect(normalizePhone("0123456789")).toBe("0123456789");
    });

    test("collapses repeated spaces in the name", async () => {
        const response = await request(app)
            .post("/register")
            .send({ ...validRegistration, fullName: "  Asha   Kumar " });

        expect(response.body.body.fullName).toBe("Asha Kumar");
    });

    test.each([
        "<script>alert(1)</script>",
        "Asha123",
        "@@@"
    ])("rejects the name %s", async (fullName) => {
        const response = await request(app)
            .post("/register")
            .send({ ...validRegistration, fullName });

        expect(response.status).toBe(400);
        expect(fieldsWithErrors(response)).toContain("fullName");
    });

    test.each(["José Núñez", "Anne-Marie O'Neil", "R. Madhan", "மதன் ராஜ்"])(
        "accepts the name %s",
        async (fullName) => {
            const response = await request(app)
                .post("/register")
                .send({ ...validRegistration, fullName });

            expect(response.status).toBe(200);
        }
    );

    test("rejects an over-long email", async () => {
        const response = await request(app)
            .post("/register")
            .send({ ...validRegistration, email: `${"a".repeat(250)}@x.com` });

        expect(fieldsWithErrors(response)).toContain("email");
    });

    test("reports every failing field at once", async () => {
        const response = await request(app)
            .post("/register")
            .send({ fullName: "", email: "nope", phone: "12", password: "short", confirmPassword: "x" });

        expect(response.status).toBe(400);
        expect(fieldsWithErrors(response)).toEqual(
            expect.arrayContaining(["fullName", "email", "phone", "password", "confirmPassword"])
        );
    });
});

describe("verification input rules", () => {
    test("accepts a token hash", async () => {
        const response = await request(app)
            .post("/verify")
            .send({ token: "a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8", type: "signup" });

        expect(response.status).toBe(200);
    });

    test.each([
        [{}, "token"],
        [{ token: "short" }, "token"],
        [{ token: "abc def ghi jkl mno pqr" }, "token"],
        [{ token: "a1b2c3d4e5f6a7b8c9d0e1f2", type: "magiclink" }, "type"]
    ])("rejects %j", async (body, field) => {
        const response = await request(app).post("/verify").send(body);

        expect(response.status).toBe(400);
        expect(fieldsWithErrors(response)).toContain(field);
    });

    test("resend needs a valid email and the password", async () => {
        const bad = await request(app).post("/resend").send({ email: "nope" });
        const good = await request(app)
            .post("/resend")
            .send({ email: "Asha@Example.com", password: "SecurePass123" });

        expect(bad.status).toBe(400);
        expect(fieldsWithErrors(bad)).toEqual(expect.arrayContaining(["email", "password"]));
        expect(good.status).toBe(200);
        expect(good.body.body.email).toBe("asha@example.com");
    });
});

// ==========================================
// TEMPLATES
// ==========================================

describe("email templates", () => {
    test("escape user-supplied names", () => {
        const email = templates.verification({
            fullName: "<img src=x onerror=alert(1)>",
            link: "http://localhost:5173/verify-email?token=abc&type=signup"
        });

        expect(email.html).not.toContain("<img src=x");
        expect(email.html).toContain("&lt;img");
        expect(email.html).toContain("token=abc&amp;type=signup");
        expect(email.text).toContain("token=abc&type=signup");
    });

    test("welcome greets by first name", () => {
        const email = templates.welcome({
            fullName: "Asha Kumar",
            shopLink: "http://x/shop",
            accountLink: "http://x/account"
        });

        expect(email.subject).toMatch(/Welcome/);
        expect(email.html).toContain("Welcome, Asha!");
    });

    test("notification escapes the message and keeps paragraphs", () => {
        const email = templates.notification({
            fullName: "Asha",
            subject: "Order shipped",
            heading: "Your order is on its way",
            message: "Line <b>one</b>\n\nSecond paragraph",
            actionLabel: "Track order",
            actionLink: "http://x/orders"
        });

        expect(email.html).toContain("Line &lt;b&gt;one&lt;/b&gt;");
        expect(email.html.match(/<p style/g).length).toBeGreaterThanOrEqual(3);
        expect(email.html).toContain("Track order");
    });
});

// ==========================================
// RESEND DELIVERY
// ==========================================

describe("sendEmail", () => {
    const saved = {};

    beforeEach(() => {
        saved.key = env.RESEND_API_KEY;
        saved.from = env.EMAIL_FROM;
        env.RESEND_API_KEY = "re_test_key";
        env.EMAIL_FROM = "Shop <hello@example.com>";
        global.fetch = jest.fn();
        jest.spyOn(console, "error").mockImplementation(() => {});
    });

    afterEach(() => {
        env.RESEND_API_KEY = saved.key;
        env.EMAIL_FROM = saved.from;
        delete global.fetch;
        console.error.mockRestore();
    });

    test("posts to the Resend API", async () => {
        global.fetch.mockResolvedValue({
            ok: true,
            json: async () => ({ id: "email-123" })
        });

        const result = await emailService.sendVerificationEmail({
            to: "asha@example.com",
            fullName: "Asha",
            tokenHash: "hash abc",
            type: "signup"
        });

        expect(result).toEqual({ id: "email-123" });

        const [url, options] = global.fetch.mock.calls[0];
        const payload = JSON.parse(options.body);

        expect(url).toBe("https://api.resend.com/emails");
        expect(options.headers.Authorization).toBe("Bearer re_test_key");
        expect(payload.from).toBe("Shop <hello@example.com>");
        expect(payload.to).toEqual(["asha@example.com"]);
        expect(payload.text).toContain(
            `${env.FRONTEND_URL.replace(/\/$/, "")}/verify-email?token=hash%20abc&type=signup`
        );
    });

    test("welcome emails carry an idempotency key", async () => {
        global.fetch.mockResolvedValue({ ok: true, json: async () => ({ id: "e" }) });

        await emailService.sendWelcomeEmail({ to: "a@b.co", fullName: "A", userId: "u1" });

        expect(global.fetch.mock.calls[0][1].headers["Idempotency-Key"]).toBe("welcome-u1");
    });

    test("a rejected email becomes a 502", async () => {
        global.fetch.mockResolvedValue({
            ok: false,
            status: 403,
            json: async () => ({ name: "validation_error", message: "domain not verified" })
        });

        await expect(
            emailService.sendEmail({ to: "a@b.co", subject: "s", html: "h", text: "t" })
        ).rejects.toMatchObject({ statusCode: 502 });
    });

    test("classifies an invalid recipient", async () => {
        global.fetch.mockResolvedValue({
            ok: false,
            status: 422,
            json: async () => ({ name: "validation_error", message: "Invalid `to` field." })
        });

        await expect(
            emailService.sendEmail({ to: "a@b.co", subject: "s", html: "h", text: "t" })
        ).rejects.toMatchObject({ statusCode: 502, details: { reason: "invalid_recipient" } });
    });

    describe("Resend sandbox sender refusing a recipient", () => {
        const sandboxRefusal = {
            ok: false,
            status: 403,
            json: async () => ({
                name: "validation_error",
                message: "You can only send testing emails to your own email address (owner@x.com)."
            })
        };
        let savedNodeEnv;

        beforeEach(() => {
            savedNodeEnv = env.NODE_ENV;
            jest.spyOn(console, "warn").mockImplementation(() => {});
            global.fetch.mockResolvedValue(sandboxRefusal);
        });

        afterEach(() => {
            env.NODE_ENV = savedNodeEnv;
            console.warn.mockRestore();
        });

        test("in development, prints the email to the console instead", async () => {
            env.NODE_ENV = "development";

            const result = await emailService.sendVerificationEmail({
                to: "customer@x.com",
                fullName: "Asha",
                tokenHash: "hash123",
                type: "signup"
            });

            expect(result).toEqual({ id: null, deliveredToConsole: true });
            const printed = console.warn.mock.calls[0][0];
            expect(printed).toContain("EMAIL NOT SENT");
            expect(printed).toContain("/verify-email?token=hash123&type=signup");
        });

        test("in production, fails with the sender_not_allowed reason", async () => {
            env.NODE_ENV = "production";

            await expect(
                emailService.sendEmail({ to: "a@b.co", subject: "s", html: "h", text: "t" })
            ).rejects.toMatchObject({ details: { reason: "sender_not_allowed" } });
            expect(console.warn).not.toHaveBeenCalled();
        });
    });

    test("a network failure becomes a 502", async () => {
        global.fetch.mockRejectedValue(new Error("ECONNRESET"));

        await expect(
            emailService.sendEmail({ to: "a@b.co", subject: "s", html: "h", text: "t" })
        ).rejects.toMatchObject({ statusCode: 502 });
    });

    test("without an API key nothing is sent", async () => {
        env.RESEND_API_KEY = "";

        await expect(
            emailService.sendEmail({ to: "a@b.co", subject: "s", html: "h", text: "t" })
        ).rejects.toMatchObject({ statusCode: 503 });
        expect(global.fetch).not.toHaveBeenCalled();
    });
});
