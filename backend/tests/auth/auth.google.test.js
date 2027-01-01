// Google sign-in through Supabase OAuth (PKCE).

const crypto = require("crypto");
const express = require("express");
const request = require("supertest");

const mockMaybeSingle = jest.fn();
const mockAdminSignOut = jest.fn();

jest.mock("../../src/database/supabase", () => ({
    supabaseAdmin: {
        from: jest.fn(() => ({
            select: jest.fn(() => ({
                eq: jest.fn(() => ({ maybeSingle: mockMaybeSingle }))
            }))
        })),
        auth: { admin: { signOut: mockAdminSignOut } }
    },
    createSupabaseAuthClient: jest.fn()
}));

jest.mock("../../src/services/email.service", () => ({
    isEmailConfigured: jest.fn(() => true),
    sendVerificationEmail: jest.fn(),
    sendWelcomeEmail: jest.fn()
}));

const env = require("../../src/config/env");
const emailService = require("../../src/services/email.service");
const validateRequest = require("../../src/middleware/validateRequest");
const { googleCallbackValidationRules } = require("../../src/modules/auth/auth.validators");

const loadService = () => {
    let service;
    // Fresh module each time: the provider-settings cache is per module.
    jest.isolateModules(() => {
        service = require("../../src/modules/auth/auth.service");
    });
    return service;
};

const jsonResponse = (status, body) => ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body
});

const CUSTOMER_PROFILE = {
    id: "user-g",
    full_name: "Asha Kumar",
    email: "asha@gmail.com",
    role: "customer",
    is_active: true
};

const tokenResponse = (createdAt) =>
    jsonResponse(200, {
        access_token: "access",
        refresh_token: "refresh",
        expires_in: 3600,
        expires_at: 1900000000,
        token_type: "bearer",
        user: { id: "user-g", email: "asha@gmail.com", created_at: createdAt }
    });

beforeEach(() => {
    jest.clearAllMocks();
    global.fetch = jest.fn();
    mockAdminSignOut.mockResolvedValue({ error: null });
    emailService.sendWelcomeEmail.mockResolvedValue({ id: "e" });
    jest.spyOn(console, "warn").mockImplementation(() => {});
    jest.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
    delete global.fetch;
    console.warn.mockRestore();
    console.error.mockRestore();
});

describe("startGoogleSignIn", () => {
    test("builds a PKCE authorize URL for Google", async () => {
        global.fetch.mockResolvedValue(jsonResponse(200, { external: { google: true } }));

        const { url, codeVerifier } = await loadService().startGoogleSignIn();
        const parsed = new URL(url);

        expect(parsed.origin + parsed.pathname).toBe(`${env.SUPABASE_URL}/auth/v1/authorize`);
        expect(parsed.searchParams.get("provider")).toBe("google");
        expect(parsed.searchParams.get("code_challenge_method")).toBe("s256");
        expect(parsed.searchParams.get("redirect_to")).toBe(
            `${env.FRONTEND_URL.replace(/\/$/, "")}/auth/callback`
        );

        // The challenge is the SHA-256 of the verifier the browser keeps.
        expect(parsed.searchParams.get("code_challenge")).toBe(
            crypto.createHash("sha256").update(codeVerifier).digest("base64url")
        );
        expect(codeVerifier).toMatch(/^[A-Za-z0-9_-]{43,128}$/);
    });

    test("refuses when Google is not enabled in Supabase", async () => {
        global.fetch.mockResolvedValue(jsonResponse(200, { external: { google: false } }));

        await expect(loadService().startGoogleSignIn()).rejects.toMatchObject({
            statusCode: 503
        });
    });

    test("each sign-in gets a different verifier", async () => {
        global.fetch.mockResolvedValue(jsonResponse(200, { external: { google: true } }));
        const service = loadService();

        const first = await service.startGoogleSignIn();
        const second = await service.startGoogleSignIn();

        expect(first.codeVerifier).not.toBe(second.codeVerifier);
    });

    test("returns to the allowed site the visitor started on", async () => {
        global.fetch.mockResolvedValue(jsonResponse(200, { external: { google: true } }));
        // The service reloads its config, so set the variable it reads.
        const original = process.env.FRONTEND_URL;
        process.env.FRONTEND_URL = "https://www.jpsmarttechlabs.com,https://jpsmarttechlabs.com";

        try {
            const { url } = await loadService().startGoogleSignIn({
                origin: "https://jpsmarttechlabs.com"
            });

            expect(new URL(url).searchParams.get("redirect_to")).toBe(
                "https://jpsmarttechlabs.com/auth/callback"
            );
        } finally {
            if (original === undefined) delete process.env.FRONTEND_URL;
            else process.env.FRONTEND_URL = original;
        }
    });

    test("never returns to a site that is not allowed", async () => {
        global.fetch.mockResolvedValue(jsonResponse(200, { external: { google: true } }));

        const { url } = await loadService().startGoogleSignIn({
            origin: "https://evil.example"
        });

        expect(new URL(url).searchParams.get("redirect_to")).toBe(
            `${env.FRONTEND_URL.replace(/\/$/, "")}/auth/callback`
        );
    });
});

describe("completeGoogleSignIn", () => {
    test("exchanges the code and returns a login-shaped result", async () => {
        global.fetch.mockResolvedValue(tokenResponse("2020-01-01T00:00:00Z"));
        mockMaybeSingle.mockResolvedValue({ data: CUSTOMER_PROFILE, error: null });

        const result = await loadService().completeGoogleSignIn({
            code: "0b9c5e1e-6c1a-4c5b-9a43-3c6f4f0d8a11",
            codeVerifier: "v".repeat(64),
            accountType: "customer"
        });

        const [url, options] = global.fetch.mock.calls[0];
        expect(url).toBe(`${env.SUPABASE_URL}/auth/v1/token?grant_type=pkce`);
        expect(JSON.parse(options.body)).toEqual({
            auth_code: "0b9c5e1e-6c1a-4c5b-9a43-3c6f4f0d8a11",
            code_verifier: "v".repeat(64)
        });

        expect(result.user).toEqual({ id: "user-g", email: "asha@gmail.com" });
        expect(result.profile.role).toBe("customer");
        expect(result.session.access_token).toBe("access");
        expect(result.session.user).toBeUndefined();
        expect(result.isNewAccount).toBe(false);
        expect(emailService.sendWelcomeEmail).not.toHaveBeenCalled();
    });

    test("welcomes a brand-new Google account", async () => {
        global.fetch.mockResolvedValue(tokenResponse(new Date().toISOString()));
        mockMaybeSingle.mockResolvedValue({ data: CUSTOMER_PROFILE, error: null });

        const result = await loadService().completeGoogleSignIn({
            code: "code-123456",
            codeVerifier: "v".repeat(64)
        });

        expect(result.isNewAccount).toBe(true);
        expect(emailService.sendWelcomeEmail).toHaveBeenCalledWith({
            to: "asha@gmail.com",
            fullName: "Asha Kumar",
            userId: "user-g"
        });
    });

    test("rejects an expired code or wrong verifier", async () => {
        global.fetch.mockResolvedValue(jsonResponse(400, { error_code: "flow_state_not_found" }));

        await expect(
            loadService().completeGoogleSignIn({ code: "code-123456", codeVerifier: "v".repeat(64) })
        ).rejects.toMatchObject({ statusCode: 400 });
    });

    test("keeps a customer Google account out of the seller portal", async () => {
        global.fetch.mockResolvedValue(tokenResponse("2020-01-01T00:00:00Z"));
        mockMaybeSingle.mockResolvedValue({ data: CUSTOMER_PROFILE, error: null });

        await expect(
            loadService().completeGoogleSignIn({
                code: "code-123456",
                codeVerifier: "v".repeat(64),
                accountType: "seller"
            })
        ).rejects.toMatchObject({ statusCode: 403 });

        expect(mockAdminSignOut).toHaveBeenCalledWith("access", "local");
    });

    test("a network failure becomes a 502", async () => {
        global.fetch.mockRejectedValue(new Error("ECONNRESET"));

        await expect(
            loadService().completeGoogleSignIn({ code: "code-123456", codeVerifier: "v".repeat(64) })
        ).rejects.toMatchObject({ statusCode: 502 });
    });
});

describe("with our own Google client", () => {
    const SITE = "https://www.jpsmarttechlabs.com";
    const saved = {};

    beforeEach(() => {
        const values = {
            GOOGLE_CLIENT_ID: "client-id",
            GOOGLE_CLIENT_SECRET: "client-secret",
            FRONTEND_URL: `${SITE},https://jpsmarttechlabs.com`
        };
        for (const [key, value] of Object.entries(values)) {
            saved[key] = process.env[key];
            process.env[key] = value;
        }
    });

    afterEach(() => {
        for (const [key, value] of Object.entries(saved)) {
            if (value === undefined) delete process.env[key];
            else process.env[key] = value;
        }
    });

    const signIn = { code: "4/0AbCd-123456", codeVerifier: "v".repeat(64), origin: SITE };

    test("opens Google directly and returns to our site", async () => {
        global.fetch.mockResolvedValue(jsonResponse(200, { external: { google: true } }));

        const { url, codeVerifier } = await loadService().startGoogleSignIn({ origin: SITE });
        const parsed = new URL(url);

        expect(parsed.host).toBe("accounts.google.com");
        expect(url).not.toContain("supabase");
        expect(url).not.toContain("client-secret");
        expect(parsed.searchParams.get("redirect_uri")).toBe(`${SITE}/auth/callback`);
        expect(parsed.searchParams.get("code_challenge")).toBe(
            crypto.createHash("sha256").update(codeVerifier).digest("base64url")
        );
    });

    test("swaps the code at Google, then signs in with the ID token", async () => {
        global.fetch
            .mockResolvedValueOnce(jsonResponse(200, { id_token: "idt", access_token: "gat" }))
            .mockResolvedValueOnce(tokenResponse("2020-01-01T00:00:00Z"));
        mockMaybeSingle.mockResolvedValue({ data: CUSTOMER_PROFILE, error: null });

        const result = await loadService().completeGoogleSignIn(signIn);
        const [google, supabase] = global.fetch.mock.calls;

        expect(google[0]).toBe("https://oauth2.googleapis.com/token");
        expect(Object.fromEntries(google[1].body)).toMatchObject({
            code: signIn.code,
            code_verifier: signIn.codeVerifier,
            redirect_uri: `${SITE}/auth/callback`
        });
        expect(supabase[0]).toMatch(/grant_type=id_token$/);
        expect(JSON.parse(supabase[1].body)).toEqual({
            provider: "google", id_token: "idt", access_token: "gat"
        });
        expect(result.session.access_token).toBe("access");
    });

    test.each([["invalid_grant", 400], ["invalid_client", 502]])("Google's %s becomes %i", async (error, statusCode) => {
        global.fetch.mockResolvedValue(jsonResponse(400, { error }));

        await expect(loadService().completeGoogleSignIn(signIn)).rejects.toMatchObject({ statusCode });
        expect(global.fetch).toHaveBeenCalledTimes(1);
    });
});

describe("Google callback input rules", () => {
    const app = express();
    app.use(express.json());
    app.post("/cb", googleCallbackValidationRules, validateRequest, (req, res) => res.json({ ok: true }));

    test("accepts Google's own codes", async () => {
        const response = await request(app)
            .post("/cb")
            .send({ code: "4/0AbCd-123456", codeVerifier: "a".repeat(64) });

        expect(response.status).toBe(200);
    });

    test("accepts a code and verifier", async () => {
        const response = await request(app)
            .post("/cb")
            .send({ code: "0b9c5e1e-6c1a-4c5b-9a43-3c6f4f0d8a11", codeVerifier: "a".repeat(64) });

        expect(response.status).toBe(200);
    });

    test.each([
        [{ codeVerifier: "a".repeat(64) }, "code"],
        [{ code: "abc def ghi", codeVerifier: "a".repeat(64) }, "code"],
        [{ code: "code-123456", codeVerifier: "short" }, "codeVerifier"],
        [{ code: "code-123456", codeVerifier: "a".repeat(64), accountType: "admin" }, "accountType"]
    ])("rejects %j", async (body, field) => {
        const response = await request(app).post("/cb").send(body);

        expect(response.status).toBe(400);
        expect(response.body.errors.map((error) => error.field)).toContain(field);
    });
});
