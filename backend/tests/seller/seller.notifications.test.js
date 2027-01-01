// Where seller notifications go: website, email, Telegram and WhatsApp.

const mockAdmin = { client: null };
jest.mock("../../src/database/supabase", () => ({
    supabaseAdmin: { from: (...args) => mockAdmin.client.from(...args) },
    createSupabaseAuthClient: jest.fn(),
    createSupabaseUserClient: jest.fn()
}));

const mockEmail = jest.fn();
jest.mock("../../src/services/email.service", () => ({
    isEmailConfigured: () => true,
    sendNotificationEmail: (...args) => mockEmail(...args)
}));

const env = require("../../src/config/env");
const { createFakeSupabase } = require("./fakeSupabase");
const notify = require("../../src/services/sellerNotifications");
const { normalizeWhatsAppNumber } = require("../../src/services/whatsapp.service");
const orderEmails = require("../../src/services/orderEmails");

const ok = (data) => ({ data, error: null });
const staff = ok([{ id: "s1", full_name: "Seller", email: "seller@example.com" }]);
const number = "+919876543210";

const useStore = (settings, more = {}) => {
    mockAdmin.client = createFakeSupabase({
        profiles: staff,
        store_settings: ok(settings ? { value: settings } : null),
        ...more
    });
};
const saved = () => mockAdmin.client.calls
    .filter((call) => call.table === "notifications")
    .flatMap((call) => call.steps.find(([step]) => step === "insert")[1]);
const whatsappBody = () => JSON.parse(global.fetch.mock.calls[0][1].body);

const realFetch = global.fetch;
beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, "error").mockImplementation(() => {});
    mockEmail.mockResolvedValue({ id: "e" });
    global.fetch = jest.fn(async () => ({ ok: true, json: async () => ({ messages: [{ id: "wa" }] }) }));
    env.WHATSAPP_ACCESS_TOKEN = "token";
    env.WHATSAPP_PHONE_NUMBER_ID = "123";
});
afterEach(() => console.error.mockRestore());
afterAll(() => { global.fetch = realFetch; });

const order = { order_id: "o1", order_number: "JP1", total_paise: 49900, payment_method: "cod" };

describe("settings", () => {
    test("everything is on by default, and only known switches are kept", () => {
        const value = notify.sanitizeSettings({
            whatsappNumber: "98765 43210",
            channels: { orders: { email: false, sms: true }, other: {} }
        });
        expect(value.whatsappNumber).toBe(number);
        expect(Object.keys(value.channels)).toEqual(["orders", "inbox", "inventory", "custom"]);
        expect(value.channels.orders).toEqual({ web: true, device: true, email: false, telegram: true, whatsapp: true });
        expect(value.telegram).toBeNull();
    });

    test.each([
        ["9876543210", number], ["09876543210", number], ["919876543210", number],
        ["+91 98765-43210", number], ["+14155550123", "+14155550123"], ["", ""],
        ["12345", null], ["hello", null]
    ])("number %s -> %s", (typed, result) => expect(normalizeWhatsAppNumber(typed)).toBe(result));

    test("a wrong number is refused", () => {
        expect(() => notify.sanitizeSettings({ whatsappNumber: "123" })).toThrow(/valid WhatsApp number/);
    });
});

describe("delivery", () => {
    test("a new order goes to all three places", async () => {
        useStore({ whatsappNumber: number });
        await orderEmails.notifyStoreOfNewOrder(order);

        expect(saved()).toEqual([expect.objectContaining({
            user_id: "s1", notification_type: "seller_orders", title: "New order JP1",
            reference_type: "order", reference_id: "o1"
        })]);
        expect(mockEmail).toHaveBeenCalledWith(expect.objectContaining({ to: "seller@example.com", subject: "New order JP1" }));

        const { to, template } = whatsappBody();
        expect(to).toBe("919876543210");
        expect(template.name).toBe("seller_alert");
        const texts = template.components[0].parameters.map((item) => item.text);
        expect(texts[0]).toBe("New order JP1");
        expect(texts[1]).toContain("Total: Rs. 499.00, Payment: Cash on Delivery");
        expect(texts.join("")).not.toMatch(/\n/);
    });

    test("each kind follows its own switches", async () => {
        useStore({
            whatsappNumber: number,
            channels: { inbox: { web: false, email: true, whatsapp: false }, custom: { web: true, email: false, whatsapp: false } }
        });
        await orderEmails.notifyStoreOfEnquiry({ name: "Asha", subject: "Hi" });
        expect(saved()).toEqual([]);
        expect(mockEmail).toHaveBeenCalledTimes(1);

        await orderEmails.notifyStoreOfCustomRequest({ request: { id: "r1", request_number: "CR-1", title: "Gear" }, name: "Asha" });
        expect(saved()).toEqual([expect.objectContaining({ notification_type: "seller_custom", reference_id: "r1" })]);
        expect(mockEmail).toHaveBeenCalledTimes(1);
        expect(global.fetch).not.toHaveBeenCalled();
    });

    test("WhatsApp is skipped without a number or server keys", async () => {
        useStore({ whatsappNumber: "" });
        await orderEmails.notifyStoreOfEnquiry({ name: "A", subject: "B" });
        env.WHATSAPP_ACCESS_TOKEN = "";
        useStore({ whatsappNumber: number });
        await orderEmails.notifyStoreOfEnquiry({ name: "A", subject: "B" });
        expect(global.fetch).not.toHaveBeenCalled();
        expect(mockEmail).toHaveBeenCalledTimes(2);
    });

    test("one failing channel doesn't stop the others or throw", async () => {
        mockEmail.mockRejectedValue(new Error("down"));
        global.fetch = jest.fn(async () => ({ ok: false, status: 400, json: async () => ({ error: { message: "bad" } }) }));
        useStore({ whatsappNumber: number }, { notifications: { data: null, error: { message: "no grant" } } });
        await expect(orderEmails.notifyStoreOfEnquiry({ name: "A", subject: "B" })).resolves.toBeUndefined();
        expect(mockEmail).toHaveBeenCalled();
        expect(global.fetch).toHaveBeenCalled();
    });
});

describe("telegram", () => {
    const { findChat, getBotUsername } = require("../../src/services/telegram.service");
    const telegram = { chatId: "555", name: "Seller" };
    const answer = (result) => { global.fetch = jest.fn(async () => ({ ok: true, json: async () => ({ ok: true, result }) })); };

    beforeEach(() => {
        env.WHATSAPP_ACCESS_TOKEN = "";
        env.TELEGRAM_BOT_TOKEN = "bot-token";
        answer({});
    });
    afterEach(() => { env.TELEGRAM_BOT_TOKEN = ""; });

    test("an alert goes to the connected chat with a link", async () => {
        useStore({ telegram });
        await orderEmails.notifyStoreOfNewOrder(order);
        expect(global.fetch).toHaveBeenCalledTimes(1);
        const [url, { body }] = global.fetch.mock.calls[0];
        expect(url).toBe("https://api.telegram.org/botbot-token/sendMessage");
        expect(JSON.parse(body)).toMatchObject({ chat_id: "555", text: expect.stringMatching(/^New order JP1[^]*\/seller\/orders$/) });
    });

    test("nothing is sent when switched off, not connected or without a token", async () => {
        useStore({ telegram, channels: { orders: { telegram: false } } });
        await orderEmails.notifyStoreOfNewOrder(order);
        useStore({});
        await orderEmails.notifyStoreOfNewOrder(order);
        env.TELEGRAM_BOT_TOKEN = "";
        useStore({ telegram });
        await orderEmails.notifyStoreOfNewOrder(order);
        expect(global.fetch).not.toHaveBeenCalled();
        expect(mockEmail).toHaveBeenCalledTimes(3);
    });

    test("only the private chat that sent the code is connected", async () => {
        const from = (id, text, type = "private") => ({ message: { text, chat: { id, type, first_name: "A", last_name: "B" } } });
        answer([from(1, "/start other"), from(2, "/start abc", "group"), {}, from(3, "/start abc")]);
        await expect(findChat("abc")).resolves.toEqual({ chatId: "3", name: "A B" });
        await expect(findChat("zzz")).rejects.toThrow(/press Start/);
    });

    test("the saved chat is checked", () => {
        expect(notify.sanitizeSettings({ telegram }).telegram).toEqual(telegram);
        expect(notify.sanitizeSettings({ telegram: { chatId: "@someone" } }).telegram).toBeNull();
        expect(notify.sanitizeSettings({ telegram: null }).telegram).toBeNull();
    });

    test("test message, and the token stays out of errors and logs", async () => {
        useStore({});
        await expect(notify.sendTest({}, "telegram")).rejects.toThrow(/Connect your Telegram/);
        useStore({ telegram });
        await expect(notify.sendTest({}, "telegram")).resolves.toEqual({ sentTo: "Seller on Telegram" });

        global.fetch = jest.fn(async () => { throw new Error("failed https://api.telegram.org/botbot-token/x"); });
        await expect(notify.sendTest({}, "telegram")).rejects.toThrow("Unable to reach Telegram right now");
        expect(await getBotUsername()).toBeNull();
        expect(JSON.stringify(console.error.mock.calls)).not.toContain("bot-token");
    });
});

describe("stock", () => {
    const run = async (hand, reserved, quantity) => {
        useStore(null, {
            order_items: ok([
                { product_id: "p1", product_name: "Lamp", quantity: quantity - 1 },
                { product_id: "p1", product_name: "Lamp", quantity: 1 }
            ]),
            inventory: ok([{ product_id: "p1", quantity_on_hand: hand, quantity_reserved: reserved, low_stock_threshold: 5 }])
        });
        await notify.notifyStockAfterOrder("o1");
        return saved().map((row) => row.message);
    };

    test("warns only when an order reaches the limit or the last unit", async () => {
        expect(await run(10, 2, 2)).toEqual([]); // 10 -> 8
        expect(await run(10, 5, 2)).toEqual(["Lamp: only 5 left"]); // 7 -> 5
        expect(await run(10, 7, 2)).toEqual([]); // 5 -> 3, told before
        expect(await run(10, 10, 3)).toEqual(["Lamp is out of stock"]); // 3 -> 0
    });
});

describe("test message", () => {
    test("needs a saved number and shows WhatsApp's reason", async () => {
        useStore(null);
        await expect(notify.sendTest({ email: "a@b.c" }, "whatsapp")).rejects.toThrow(/Save your WhatsApp number/);

        useStore({ whatsappNumber: number });
        await expect(notify.sendTest({ email: "a@b.c" }, "whatsapp")).resolves.toEqual({ sentTo: number });

        global.fetch = jest.fn(async () => ({ ok: false, status: 404, json: async () => ({ error: { message: "template name does not exist" } }) }));
        await expect(notify.sendTest({ email: "a@b.c" }, "whatsapp")).rejects.toThrow(/template name does not exist/);
    });
});
