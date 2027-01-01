// Notifications on the seller's phones and computers (Web Push).

const mockAdmin = { client: null };
jest.mock("../../src/database/supabase", () => ({
    supabaseAdmin: { from: (...args) => mockAdmin.client.from(...args) },
    createSupabaseAuthClient: jest.fn(),
    createSupabaseUserClient: jest.fn()
}));
jest.mock("../../src/services/email.service", () => ({
    isEmailConfigured: () => false,
    sendNotificationEmail: jest.fn()
}));

const webpush = require("web-push");
const { createFakeSupabase } = require("./fakeSupabase");

const ok = (data) => ({ data, error: null });
const pair = webpush.generateVAPIDKeys();
const savedKeys = ok({ public_key: pair.publicKey, private_key: pair.privateKey });
const device = (name) => ({ endpoint: `https://push.example.com/${name}`, p256dh: "p", auth: "a" });
const callsTo = (table) => mockAdmin.client.calls.filter((call) => call.table === table);
const step = (call, name) => call.steps.find(([key]) => key === name);

let push;
let notify;
let send;
const load = (results) => {
    mockAdmin.client = createFakeSupabase({
        profiles: ok([{ id: "s1" }]), store_settings: ok(null), push_keys: savedKeys, ...results
    });
    jest.isolateModules(() => {
        // Same web-push for the service and the spy, and no remembered key.
        send = jest.spyOn(require("web-push"), "sendNotification").mockResolvedValue({ statusCode: 201 });
        push = require("../../src/services/devicePush.service");
        notify = require("../../src/services/sellerNotifications");
    });
};

beforeEach(() => jest.spyOn(console, "error").mockImplementation(() => {}));
afterEach(() => jest.restoreAllMocks());

test("the key pair is made once, and only the public half is returned", async () => {
    load({ push_keys: [ok(null), ok(null), savedKeys] });
    await expect(push.getPublicKey()).resolves.toEqual({ key: pair.publicKey });
    expect(step(callsTo("push_keys")[1], "upsert")[2]).toEqual({ onConflict: "id", ignoreDuplicates: true });
    await push.getPublicKey();
    expect(callsTo("push_keys")).toHaveLength(3);
});

test("a device is saved for the signed-in seller", async () => {
    load();
    await push.saveDevice("s1", { endpoint: "https://push.example.com/1", keys: { p256dh: "p", auth: "a" } });
    expect(step(callsTo("push_subscriptions")[0], "upsert")[1]).toMatchObject({ user_id: "s1", p256dh: "p", auth: "a" });
});

test("a notification goes to every device, and dropped devices are removed", async () => {
    load({ push_subscriptions: [ok([device("phone"), device("laptop"), device("old")]), ok(null)] });
    send.mockImplementation(async ({ endpoint }) => {
        if (endpoint.endsWith("old")) throw Object.assign(new Error("gone"), { statusCode: 410 });
        if (endpoint.endsWith("laptop")) throw Object.assign(new Error("busy"), { statusCode: 503 });
    });
    await notify.notifySellers("orders", { title: "New order JP1", message: "Order JP1\n\nTotal: Rs. 5" });

    expect(send).toHaveBeenCalledTimes(3);
    expect(JSON.parse(send.mock.calls[0][1])).toEqual({
        title: "New order JP1", body: "Order JP1\nTotal: Rs. 5", path: "/seller/orders"
    });
    expect(step(callsTo("push_subscriptions")[1], "in")).toEqual(["in", "endpoint", ["https://push.example.com/old"]]);
});

test("nothing is sent when the seller switched Device off", async () => {
    load({
        store_settings: ok({ value: { channels: { orders: { device: false } } } }),
        push_subscriptions: ok([device("phone")])
    });
    await notify.notifySellers("orders", { title: "A", message: "B" });
    expect(send).not.toHaveBeenCalled();
});

test("the test message says how many devices got it, or that none did", async () => {
    load({ push_subscriptions: ok([device("phone"), device("laptop")]) });
    await expect(notify.sendTest({ id: "s1" }, "device")).resolves.toEqual({ sentTo: "2 devices" });
    load({ push_subscriptions: ok([]) });
    await expect(notify.sendTest({ id: "s1" }, "device")).rejects.toThrow(/No device/);
});

test("forgetting devices never fails a password change", async () => {
    load({ push_subscriptions: { data: null, error: { message: "no table" } } });
    await expect(push.forgetDevices("s1")).resolves.toBeUndefined();
});

test.each([
    ["https://fcm.googleapis.com/fcm/send/abc:APA91b", 0], ["https://web.push.apple.com/QK1", 0],
    ["https://updates.push.services.mozilla.com/wpush/v2/gAAA", 0], ["https://wns2-by3p.notify.windows.com/w/?token=BQ%3d", 0],
    ["http://fcm.googleapis.com/x", 1], ["https://10.0.0.1/x", 1], ["https://localhost/x", 1], ["https://[::1]/x", 1]
])("device address %s", async (endpoint, refused) => {
    const { removeDeviceValidator } = require("../../src/modules/seller/seller.validators");
    const req = { body: { endpoint } };
    await removeDeviceValidator[0].run(req);
    expect(require("express-validator").validationResult(req).array().length > 0 ? 1 : 0).toBe(refused);
});
