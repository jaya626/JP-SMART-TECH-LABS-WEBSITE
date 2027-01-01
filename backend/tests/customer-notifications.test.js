// Customer notifications: order updates on the website and by mail, and
// offers announced by the seller to customers who want them.

const mockAdmin = { client: null };
jest.mock("../src/database/supabase", () => ({
    supabaseAdmin: { from: (...args) => mockAdmin.client.from(...args) },
    createSupabaseAuthClient: jest.fn(),
    createSupabaseUserClient: jest.fn()
}));

const request = require("supertest");
const env = require("../src/config/env");
const { createFakeSupabase } = require("./seller/fakeSupabase");
const customers = require("../src/services/customerNotifications");
const orderEmails = require("../src/services/orderEmails");
const { announce, getOverview } = require("../src/modules/seller/seller.announcements.service");
const app = require("../src/app");

const ok = (data) => ({ data, error: null });
const callsTo = (table, client = mockAdmin.client) => client.calls.filter((call) => call.table === table);
const step = (call, name) => call?.steps.find(([key]) => key === name);
const inserted = (table) => callsTo(table).flatMap((call) => step(call, "insert")?.[1] || []);
const ID = "11111111-1111-4111-8111-111111111111";
const USERS = ["a", "b", "c"].map((letter) => ({
    id: letter.repeat(8) + "-1111-4111-8111-111111111111", full_name: `User ${letter}`, email: `${letter}@example.com`
}));

const realFetch = global.fetch;
beforeEach(() => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    global.fetch = jest.fn(async () => ({ ok: true, status: 200, json: async () => ({ data: [] }) }));
    env.RESEND_API_KEY = "key";
    env.EMAIL_FROM = "Shop <shop@example.com>";
});
afterEach(() => console.error.mockRestore());
afterAll(() => { global.fetch = realFetch; });
const mails = () => global.fetch.mock.calls.flatMap(([, { body }]) => JSON.parse(body));

describe("order updates", () => {
    const order = { id: ID, order_number: "JP1", total_paise: 100 };
    const person = ok({ full_name: "Asha", email: "asha@example.com" });

    test.each(["confirmed", "processing", "shipped", "delivered", "cancelled"])("%s goes to the bell and by mail", async (status) => {
        mockAdmin.client = createFakeSupabase({ profiles: person });
        await orderEmails.notifyOrderStatus("u1", order, status, {});
        expect(inserted("notifications")).toEqual([expect.objectContaining({
            user_id: "u1", notification_type: `order_${status}`, reference_type: "order", reference_id: ID,
            title: expect.stringContaining("JP1")
        })]);
        expect(mails()[0]).toMatchObject({ to: ["asha@example.com"] });
        expect(mails()[0].html).not.toContain("Stop offer emails");
    });

    test("a new order and a refund too, and mail still goes when the website part fails", async () => {
        mockAdmin.client = createFakeSupabase({ profiles: person, notifications: { data: null, error: { message: "no" } } });
        await expect(orderEmails.notifyOrderPlaced("u1", { ...order, order_id: ID })).resolves.toBeUndefined();
        await orderEmails.notifyRefund("u1", order, 100);
        expect(inserted("notifications").map((row) => row.notification_type)).toEqual(["order_placed", "refund_processed"]);
        expect(mails()).toHaveLength(2);
    });
});

describe("announcements", () => {
    const coupon = { id: ID, code: "SAVE", is_active: true, starts_at: "2020-01-01", expires_at: null, usage_count: 0 };
    const input = { kind: "coupon", id: ID, title: "Save 10%", message: "Use SAVE", channels: { web: true, email: true } };
    const setUp = (more = {}) => {
        mockAdmin.client = createFakeSupabase({
            announcements: [ok([]), ok({ id: "an1", created_at: "now" }), ok(null)],
            profiles: ok(USERS),
            notification_preferences: ok([
                { user_id: USERS[1].id, offers_email: false, offers_web: true },
                { user_id: USERS[2].id, offers_email: true, offers_web: false }
            ]),
            ...more
        });
    };
    const send = (change = {}, row = coupon) =>
        announce(createFakeSupabase({ coupons: ok(row), promo_banners: ok(row) }), "s1", { ...input, ...change }, "https://api.example.com/api/v1");

    test("goes to customers by their own choices, with an unsubscribe link", async () => {
        setUp();
        await expect(send()).resolves.toMatchObject({ web: 2, email: 2, emailFailed: 0 });
        expect(inserted("notifications").map((row) => row.user_id)).toEqual([USERS[0].id, USERS[1].id]);
        expect(inserted("notifications")[0]).toMatchObject({ notification_type: "offer", metadata: { path: "/shop" }, reference_id: ID });
        expect(mails().map((mail) => mail.to[0])).toEqual(["a@example.com", "c@example.com"]);
        expect(global.fetch.mock.calls[0][0]).toBe("https://api.resend.com/emails/batch");

        const [mail] = mails();
        expect(mail.headers["List-Unsubscribe"]).toMatch(/^<https:\/\/api\.example\.com\/api\/v1\/notifications\/unsubscribe\?u=.+&t=[\w-]{43}>$/);
        expect(mail.headers["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
        expect(mail.html).toContain("Stop offer emails");
        expect(step(callsTo("announcements")[2], "update")[1]).toEqual({ website_count: 2, email_count: 2 });
    });

    test("only the chosen places are used", async () => {
        setUp();
        await expect(send({ channels: { web: true, email: false } })).resolves.toMatchObject({ web: 2, email: 0 });
        expect(global.fetch).not.toHaveBeenCalled();
        await expect(send({ channels: { web: false, email: false } })).rejects.toThrow(/Choose Website/);
    });

    test.each([
        ["inactive", { is_active: false }], ["expired", { expires_at: "2021-01-01" }],
        ["not started", { starts_at: "2999-01-01" }], ["used up", { max_uses: 1, usage_count: 1 }]
    ])("a coupon that is %s is refused", async (_name, change) => {
        setUp();
        await expect(send({}, { ...coupon, ...change })).rejects.toThrow(/Only an active coupon/);
        expect(inserted("notifications")).toEqual([]);
    });

    test("an offer must be live, and links to other sites open our home page", async () => {
        setUp();
        await expect(send({ kind: "banner" }, { id: ID, is_active: false })).rejects.toThrow(/live on the home page/);
        await send({ kind: "banner" }, { id: ID, is_active: true, link_url: "https://other.example.com" });
        expect(inserted("notifications")[0].metadata).toEqual({ path: "/" });
    });

    test("the same one can't be sent twice by accident", async () => {
        setUp({ announcements: ok([{ id: "earlier" }]) });
        await expect(send()).rejects.toThrow(/less than 10 minutes/);
    });

    test("nothing is sent when the customers' choices can't be read", async () => {
        setUp({ notification_preferences: { data: null, error: { code: "42P01", message: "missing" } } });
        await expect(send()).rejects.toThrow(/customer list/);
        expect(inserted("notifications")).toEqual([]);
        expect(global.fetch).not.toHaveBeenCalled();
    });

    test("one bad address doesn't stop the others; a used-up daily limit is reported", async () => {
        setUp();
        let call = 0;
        global.fetch = jest.fn(async () => {
            call += 1;
            return { ok: call === 2, status: call === 2 ? 200 : 422, json: async () => ({}) };
        });
        await expect(send()).resolves.toMatchObject({ email: 1, emailFailed: 1 });

        setUp();
        global.fetch = jest.fn(async () => ({ ok: false, status: 429, json: async () => ({ name: "daily_quota_exceeded" }) }));
        await expect(send()).resolves.toMatchObject({ web: 2, email: 0, emailFailed: 2 });
    });

    test("the overview gives the latest one of each and the audience", async () => {
        setUp({ announcements: ok([{ reference_id: ID, website_count: 5, created_at: "new" }, { reference_id: ID, website_count: 1, created_at: "old" }]) });
        const { last, audience } = await getOverview();
        expect(last[ID].created_at).toBe("new");
        expect(audience).toEqual({ web: 2, email: 2, emailReady: true });
    });
});

describe("unsubscribe", () => {
    const url = (token) => `/api/v1/notifications/unsubscribe?u=${ID}&t=${token}`;

    test("the signed link stops offer emails without signing in", async () => {
        mockAdmin.client = createFakeSupabase({});
        const res = await request(app).post(url(customers.unsubscribeToken(ID))).type("form").send("List-Unsubscribe=One-Click");
        expect(res.status).toBe(200);
        expect(step(callsTo("notification_preferences")[0], "upsert")[1]).toMatchObject({ user_id: ID, offers_email: false });
    });

    test("another customer's or a made-up link is refused, and opening it changes nothing", async () => {
        mockAdmin.client = createFakeSupabase({});
        expect((await request(app).post(url(customers.unsubscribeToken("other")))).status).toBe(400);
        expect((await request(app).post(url("x"))).status).toBe(400);
        const res = await request(app).get(url(customers.unsubscribeToken(ID)));
        expect(res.status).toBe(302);
        expect(res.headers.location).toContain("/unsubscribe?u=");
        expect(mockAdmin.client.calls).toEqual([]);
    });
});
