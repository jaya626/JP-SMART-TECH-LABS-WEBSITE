// Cookie sessions: sign-in sets HttpOnly cookies and never returns the
// tokens; the session cookie authenticates; CSRF and origin checks guard
// state-changing requests; refresh rotates; logout always clears.

const request = require("supertest");

jest.mock("../../src/utils/turnstile", () => ({
    verifyTurnstileToken: jest.fn(() => Promise.resolve())
}));

jest.mock("../../src/modules/auth/auth.service", () => ({
    loginCustomer: jest.fn(),
    refreshCustomerSession: jest.fn(),
    logoutCustomer: jest.fn(() => Promise.resolve({ message: "Logout successful" })),
    getCurrentCustomer: jest.fn(() => Promise.resolve({ id: "user-1", role: "customer" }))
}));

jest.mock("../../src/database/supabase", () => {
    const query = {
        select: () => query,
        eq: () => query,
        maybeSingle: () => Promise.resolve({ data: { role: "customer", is_active: true }, error: null })
    };
    return {
        supabaseAdmin: {
            auth: {
                getUser: jest.fn((token) =>
                    Promise.resolve(
                        token === "good-access"
                            ? { data: { user: { id: "user-1", email: "a@example.com" } }, error: null }
                            : { data: { user: null }, error: { message: "bad" } }
                    )
                )
            },
            from: () => query
        },
        createSupabaseUserClient: jest.fn(() => ({ from: () => query }))
    };
});

const authService = require("../../src/modules/auth/auth.service");
const app = require("../../src/app");

const SESSION = {
    access_token: "good-access",
    refresh_token: "refresh-1",
    expires_at: 2000000000,
    expires_in: 3600,
    token_type: "bearer"
};

const loginResult = () => ({
    user: { id: "user-1", email: "a@example.com" },
    profile: { id: "user-1", role: "customer", is_active: true },
    session: { ...SESSION }
});

const cookieMap = (res) =>
    Object.fromEntries(
        (res.headers["set-cookie"] || []).map((line) => {
            const [pair, ...attributes] = line.split(";").map((part) => part.trim());
            const [name, ...value] = pair.split("=");
            return [name, { value: value.join("="), attributes: attributes.map((a) => a.toLowerCase()) }];
        })
    );

const login = async (body = {}) => {
    authService.loginCustomer.mockResolvedValueOnce(loginResult());
    return request(app)
        .post("/api/v1/auth/login")
        .send({ email: "a@example.com", password: "SecurePass123", accountType: "customer", ...body });
};

const cookieHeader = (res) =>
    Object.entries(cookieMap(res))
        .map(([name, cookie]) => `${name}=${cookie.value}`)
        .join("; ");

describe("sign-in", () => {
    test("sets HttpOnly SameSite=Lax cookies and returns no tokens", async () => {
        const res = await login();
        expect(res.status).toBe(200);

        const cookies = cookieMap(res);
        for (const name of ["jp_at", "jp_rt", "jp_csrf"]) {
            expect(cookies[name]).toBeDefined();
            expect(cookies[name].attributes).toContain("httponly");
            expect(cookies[name].attributes).toContain("samesite=lax");
        }
        expect(cookies.jp_rt.attributes).toContain("path=/api/v1/auth");

        const text = JSON.stringify(res.body);
        expect(text).not.toContain("good-access");
        expect(text).not.toContain("refresh-1");
        expect(res.body.data.session.expires_at).toBe(SESSION.expires_at);
        expect(res.body.data.csrfToken).toBe(cookies.jp_csrf.value);
    });

    test("without 'remember me' the cookies end with the browser session", async () => {
        const cookies = cookieMap(await login());
        expect(cookies.jp_rt.attributes.some((a) => a.startsWith("max-age"))).toBe(false);
        expect(cookies.jp_at.attributes.some((a) => a.startsWith("max-age"))).toBe(false);
    });

    test("with 'remember me' the refresh cookie lasts 180 days", async () => {
        const cookies = cookieMap(await login({ remember: true }));
        expect(cookies.jp_rt.attributes).toContain(`max-age=${180 * 24 * 60 * 60}`);
    });

    test("each sign-in gets a new CSRF token", async () => {
        const first = (await login()).body.data.csrfToken;
        const second = (await login()).body.data.csrfToken;
        expect(first).not.toBe(second);
    });
});

describe("session cookie authentication", () => {
    test("the cookie alone signs the request in", async () => {
        const res = await login();
        const me = await request(app).get("/api/v1/auth/me").set("Cookie", cookieHeader(res));
        expect(me.status).toBe(200);
        expect(me.headers["cache-control"]).toBe("no-store");
    });

    test("no cookie and no header is refused", async () => {
        const me = await request(app).get("/api/v1/auth/me");
        expect(me.status).toBe(401);
    });
});

describe("CSRF protection", () => {
    test("a cookie-authenticated write without the token is refused", async () => {
        const res = await login();
        const write = await request(app)
            .post("/api/v1/cart/items")
            .set("Cookie", cookieHeader(res))
            .send({ productId: "x" });
        expect(write.status).toBe(403);
        expect(write.body.code).toBe("CSRF_FAILED");
    });

    test("a wrong token is refused", async () => {
        const res = await login();
        const write = await request(app)
            .post("/api/v1/cart/items")
            .set("Cookie", cookieHeader(res))
            .set("X-CSRF-Token", "not-the-token")
            .send({ productId: "x" });
        expect(write.status).toBe(403);
    });

    test("the matching token gets past the check", async () => {
        const res = await login();
        const write = await request(app)
            .post("/api/v1/cart/items")
            .set("Cookie", cookieHeader(res))
            .set("X-CSRF-Token", res.body.data.csrfToken)
            .send({});
        // Past CSRF: now the normal input validation answers.
        expect(write.status).not.toBe(403);
    });

    test("a write from another website is refused even with the token", async () => {
        const res = await login();
        const write = await request(app)
            .post("/api/v1/cart/items")
            .set("Origin", "https://evil.example")
            .set("Cookie", cookieHeader(res))
            .set("X-CSRF-Token", res.body.data.csrfToken)
            .send({});
        expect(write.status).toBe(403);
    });

    test("an explicit Bearer request needs no CSRF token", async () => {
        const write = await request(app)
            .post("/api/v1/cart/items")
            .set("Authorization", "Bearer good-access")
            .send({});
        expect(write.status).not.toBe(403);
    });

    test("reads are never blocked", async () => {
        const res = await login();
        const read = await request(app).get("/api/v1/auth/me").set("Cookie", cookieHeader(res));
        expect(read.status).toBe(200);
    });
});

describe("refresh and logout", () => {
    test("refresh reads the cookie, rotates the tokens and the CSRF token", async () => {
        const res = await login();
        authService.refreshCustomerSession.mockResolvedValueOnce({
            ...loginResult(),
            session: { ...SESSION, access_token: "good-access", refresh_token: "refresh-2" }
        });

        const refreshed = await request(app).post("/api/v1/auth/refresh").set("Cookie", cookieHeader(res)).send({});

        expect(refreshed.status).toBe(200);
        expect(authService.refreshCustomerSession).toHaveBeenLastCalledWith("refresh-1");
        expect(cookieMap(refreshed).jp_rt.value).toBe("refresh-2");
        expect(refreshed.body.data.csrfToken).not.toBe(res.body.data.csrfToken);
        expect(JSON.stringify(refreshed.body)).not.toContain("refresh-2");
    });

    test("a refused refresh token clears the cookies", async () => {
        const ApiError = require("../../src/utils/ApiError");
        authService.refreshCustomerSession.mockRejectedValueOnce(new ApiError(401, "Invalid or expired refresh token"));

        const refreshed = await request(app).post("/api/v1/auth/refresh").set("Cookie", "jp_rt=old").send({});
        expect(refreshed.status).toBe(401);
        expect(cookieMap(refreshed).jp_rt.value).toBe("");
    });

    test("an old-style session can move to cookies with its refresh token", async () => {
        authService.refreshCustomerSession.mockResolvedValueOnce(loginResult());
        const moved = await request(app).post("/api/v1/auth/refresh").send({ refreshToken: "legacy-refresh" });
        expect(moved.status).toBe(200);
        expect(authService.refreshCustomerSession).toHaveBeenLastCalledWith("legacy-refresh");
        expect(cookieMap(moved).jp_at).toBeDefined();
    });

    test("logout ends the Supabase session and clears every cookie", async () => {
        const res = await login();
        const out = await request(app).post("/api/v1/auth/logout").set("Cookie", cookieHeader(res));

        expect(out.status).toBe(200);
        expect(authService.logoutCustomer).toHaveBeenLastCalledWith("good-access");
        const cleared = cookieMap(out);
        for (const name of ["jp_at", "jp_rt", "jp_csrf"]) {
            expect(cleared[name].value).toBe("");
            expect(cleared[name].attributes.some((a) => a.startsWith("expires=thu, 01 jan 1970"))).toBe(true);
        }
    });

    test("logout with an expired access token still ends the session", async () => {
        authService.logoutCustomer.mockRejectedValueOnce(new Error("expired"));
        authService.refreshCustomerSession.mockResolvedValueOnce({
            ...loginResult(),
            session: { ...SESSION, access_token: "fresh-access" }
        });

        const out = await request(app).post("/api/v1/auth/logout").set("Cookie", "jp_at=stale; jp_rt=refresh-1");

        expect(out.status).toBe(200);
        expect(authService.logoutCustomer).toHaveBeenLastCalledWith("fresh-access");
    });

    test("logout with no session at all still answers and clears", async () => {
        const out = await request(app).post("/api/v1/auth/logout");
        expect(out.status).toBe(200);
        expect(cookieMap(out).jp_at.value).toBe("");
    });
});
