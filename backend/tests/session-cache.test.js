// Recently checked sign-ins: fewer questions to Supabase, without keeping
// anybody signed in who should not be.

jest.mock("../src/database/supabase", () => ({
    supabaseAdmin: { auth: { getUser: jest.fn() }, from: jest.fn() },
    createSupabaseUserClient: jest.fn(() => ({}))
}));

const express = require("express");
const request = require("supertest");

const { supabaseAdmin } = require("../src/database/supabase");
const authenticate = require("../src/middleware/authenticate");
const authorize = require("../src/middleware/authorize");
const { forgetUser, forgetToken, clearSessionCache, TTL_MS } = require("../src/utils/sessionCache");

const token = (name, seconds = 3600) => {
    const part = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
    return `${part({ alg: "ES256" })}.${part({ sub: name, exp: Math.floor(Date.now() / 1000) + seconds })}.signature`;
};

let profile;
let profileReads;

const app = express();
app.get("/mine", authenticate, authorize("customer"), (req, res) => res.json(req.user));
app.post("/mine", authenticate, authorize("customer"), (req, res) => res.json(req.user));
app.get("/seller", authenticate, authorize("seller"), (req, res) => res.json(req.user));
app.use((error, req, res, _next) => res.status(error.statusCode || 500).json({ message: error.message }));

const ask = (path, value, method = "get") => request(app)[method](path).set("Authorization", `Bearer ${value}`);
const checks = () => supabaseAdmin.auth.getUser.mock.calls.length;

beforeEach(() => {
    clearSessionCache();
    jest.clearAllMocks();
    profile = { role: "customer", is_active: true };
    profileReads = 0;
    supabaseAdmin.auth.getUser.mockImplementation(async (value) => {
        const { sub } = JSON.parse(Buffer.from(value.split(".")[1], "base64url"));
        return { data: { user: { id: sub, email: `${sub}@example.com` } }, error: null };
    });
    supabaseAdmin.from.mockImplementation(() => {
        const query = { select: () => query, eq: () => query, maybeSingle: async () => { profileReads += 1; return { data: profile, error: null }; } };
        return query;
    });
});

afterEach(() => jest.restoreAllMocks());

test("the requests of one page view ask Supabase once", async () => {
    const mine = token("anna");
    const all = await Promise.all([1, 2, 3, 4, 5].map(() => ask("/mine", mine)));
    expect(all.every((res) => res.status === 200 && res.body.id === "anna")).toBe(true);
    await ask("/mine", mine);
    expect(checks()).toBe(1);
    expect(profileReads).toBe(1);
});

test("customers are never mixed up", async () => {
    const [anna, bala] = await Promise.all([ask("/mine", token("anna")), ask("/mine", token("bala"))]);
    expect([anna.body.id, bala.body.id]).toEqual(["anna", "bala"]);
});

test("changes are checked every time", async () => {
    const mine = token("anna");
    await ask("/mine", mine);
    await ask("/mine", mine, "post");
    await ask("/mine", mine, "post");
    expect(checks()).toBe(3);
    expect(profileReads).toBe(3);
});

test.each([
    ["signing out", (mine) => forgetToken(mine)],
    ["changing the password", () => forgetUser("anna")]
])("%s ends page views at once", async (_label, forget) => {
    const mine = token("anna");
    await ask("/mine", mine);
    forget(mine);
    supabaseAdmin.auth.getUser.mockResolvedValue({ data: { user: null }, error: { message: "gone" } });
    expect((await ask("/mine", mine)).status).toBe(401);
});

test("an answer on its way while signing out is not kept", async () => {
    const mine = token("anna");
    let answer;
    supabaseAdmin.auth.getUser.mockImplementationOnce(() => new Promise((resolve) => { answer = resolve; }));
    const first = ask("/mine", mine).then((res) => res);
    while (!answer) await new Promise((resolve) => setTimeout(resolve, 5));
    forgetToken(mine);
    answer({ data: { user: { id: "anna" } }, error: null });
    await first;
    await ask("/mine", mine);
    expect(checks()).toBe(2);
});

test("a refused sign-in is not remembered", async () => {
    const mine = token("anna");
    supabaseAdmin.auth.getUser.mockResolvedValueOnce({ data: { user: null }, error: { message: "busy" } });
    expect((await ask("/mine", mine)).status).toBe(401);
    expect((await ask("/mine", mine)).status).toBe(200);
});

test.each([
    [{ name: "AuthRetryableFetchError", status: 0 }],
    [{ name: "AuthApiError", status: 429 }],
    [{ name: "AuthApiError", status: 503 }]
])("Supabase being unreachable does not count as an expired sign-in", async (error) => {
    const mine = token("anna");
    supabaseAdmin.auth.getUser.mockResolvedValueOnce({ data: { user: null }, error });
    expect((await ask("/mine", mine)).status).toBe(503);
    expect((await ask("/mine", mine)).status).toBe(200);
});

test("an entry ends after two minutes, and never outlives the token", async () => {
    const long = token("anna");
    const short = token("bala", 30);
    await ask("/mine", long);
    await ask("/mine", short);
    const now = Date.now();
    const clock = jest.spyOn(Date, "now").mockReturnValue(now + 31 * 1000);
    await ask("/mine", long);
    expect(checks()).toBe(2);
    await ask("/mine", short);
    expect(checks()).toBe(3);
    clock.mockReturnValue(now + TTL_MS + 1000);
    await ask("/mine", long);
    expect(checks()).toBe(4);
});

test("staff rights and closed accounts are read every time", async () => {
    profile = { role: "seller", is_active: true };
    await ask("/seller", token("s"));
    profile = { role: "customer", is_active: true };
    expect((await ask("/seller", token("s"))).status).toBe(403);

    profile = { role: "customer", is_active: false };
    expect((await ask("/mine", token("c"))).status).toBe(403);
    profile = { role: "customer", is_active: true };
    expect((await ask("/mine", token("c"))).status).toBe(200);
});
