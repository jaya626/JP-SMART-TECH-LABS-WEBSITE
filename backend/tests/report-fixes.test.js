// Fixes for the website test report of 29 December 2026.

const mockAdmin = { client: null };
const mockSignIn = jest.fn();
jest.mock("../src/database/supabase", () => ({
    supabaseAdmin: {
        from: (table) => mockAdmin.client.from(table),
        rpc: (...args) => mockAdmin.client.rpc(...args),
        auth: { admin: { signOut: jest.fn(async () => ({})) } },
        storage: { from: () => ({}) }
    },
    createSupabaseAuthClient: () => ({ auth: { signInWithPassword: mockSignIn } }),
    createSupabaseUserClient: jest.fn()
}));
const mockSend = jest.fn(async () => {});
jest.mock("../src/services/email.service", () => ({ isEmailConfigured: () => true, sendNotificationEmail: mockSend }));

const express = require("express");
const request = require("supertest");
const { createFakeSupabase } = require("./seller/fakeSupabase");
const { loginValidationRules, registerValidationRules } = require("../src/modules/auth/auth.validators");
const { updateProfileValidator } = require("../src/modules/account/account.validators");
const auth = require("../src/modules/auth/auth.service");
const cart = require("../src/modules/cart/cart.service");
const emails = require("../src/services/orderEmails");
const engagement = require("../src/modules/seller/seller.engagement.service");
const { handleEvent } = require("../src/modules/checkout/razorpay.webhook");
const { createServiceRequest } = require("../src/modules/services/serviceRequest.service");
const { buildInvoice } = require("../src/services/invoice.service");
const { SETTINGS } = require("../src/modules/seller/seller.store.service");
const { csrfProtection } = require("../src/middleware/csrf");
const { clearCacheOnWrite, cacheStats } = require("../src/middleware/publicCache");
const { limitUpload, MAX_AT_ONCE } = require("../src/middleware/uploadLimits");
const promotions = require("../src/modules/promotions/promotion.routes");
const errorHandler = require("../src/middleware/errorHandler");

const ok = (data) => ({ data, error: null });
const flush = () => new Promise((resolve) => setTimeout(resolve, 20));
const staff = ok([{ full_name: "Seller", email: "seller@example.com" }]);

beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => console.error.mockRestore());

describe("email addresses", () => {
    const app = express();
    app.use(express.json());
    app.post("/", loginValidationRules, (req, res) => res.json(req.body));

    test("dots and +tags are kept, letters become lower case", async () => {
        const res = await request(app).post("/").send({ email: " John.Doe+shop@Gmail.com ", password: "x", accountType: "customer" });
        expect(res.body.email).toBe("john.doe+shop@gmail.com");
    });

    const session = { data: { user: { id: "u1", email: "johndoe@gmail.com" }, session: { access_token: "t" } }, error: null };
    const wrong = { data: {}, error: { code: "invalid_credentials" } };
    const profile = (role) => createFakeSupabase({ profiles: ok({ id: "u1", role, is_active: true }) });

    test("an account saved in the old form can still log in", async () => {
        mockAdmin.client = profile("customer");
        mockSignIn.mockResolvedValueOnce(wrong).mockResolvedValueOnce(session);
        await auth.loginCustomer({ email: "john.doe@gmail.com", password: "x" });
        expect(mockSignIn.mock.calls.map(([input]) => input.email)).toEqual(["john.doe@gmail.com", "johndoe@gmail.com"]);
    });

    test("a wrong password is tried once for an address with one form", async () => {
        mockSignIn.mockResolvedValue(wrong);
        await expect(auth.loginCustomer({ email: "asha@example.com", password: "x" })).rejects.toMatchObject({ statusCode: 401 });
        expect(mockSignIn).toHaveBeenCalledTimes(1);
    });

    test("admins use the seller login, customers cannot", async () => {
        mockSignIn.mockResolvedValue(session);
        mockAdmin.client = profile("admin");
        await expect(auth.loginCustomer({ email: "a@b.co", password: "x", expectedRole: "seller" })).resolves.toBeTruthy();
        await expect(auth.loginCustomer({ email: "a@b.co", password: "x", expectedRole: "customer" })).rejects.toMatchObject({ statusCode: 403 });
        mockAdmin.client = profile("customer");
        await expect(auth.loginCustomer({ email: "a@b.co", password: "x", expectedRole: "seller" })).rejects.toMatchObject({ statusCode: 403 });
    });
});

describe("phone numbers", () => {
    const app = express();
    app.use(express.json());
    app.post("/register", registerValidationRules, updateProfileValidator.at(-1), (req, res) => res.json(req.body));
    app.post("/profile", updateProfileValidator, (req, res) => res.json(req.body));
    const person = { fullName: "Asha Kumar", email: "a@b.co", password: "Password1", confirmPassword: "Password1" };

    test.each(["12345678", "0000000000", "5876543210", "+14155550123"])("%s is refused by sign-up and profile alike", async (phone) => {
        for (const path of ["/register", "/profile"]) {
            const res = await request(app).post(path).send({ ...person, phone });
            expect([path, res.status]).toEqual([path, 400]);
        }
    });

    test("an Indian mobile number is accepted by both", async () => {
        for (const path of ["/register", "/profile"]) {
            expect((await request(app).post(path).send({ ...person, phone: "+91 98765-43210" })).status).toBe(200);
        }
    });
});

describe("the store hears about new orders", () => {
    const order = { order_number: "JP1", total_paise: 13000, payment_method: "cod" };

    test("an email for a new order", async () => {
        mockAdmin.client = createFakeSupabase({ profiles: staff, store_settings: ok(null) });
        await emails.notifyStoreOfNewOrder(order);
        expect(mockSend).toHaveBeenCalledWith(expect.objectContaining({ to: "seller@example.com", subject: "New order JP1" }));
    });

    test("no email when the seller switched it off", async () => {
        mockAdmin.client = createFakeSupabase({ profiles: staff, store_settings: ok({ value: { channels: { orders: { email: false }, inbox: { email: false } } } }) });
        await emails.notifyStoreOfNewOrder(order);
        await emails.notifyStoreOfEnquiry({ name: "A", subject: "B" });
        expect(mockSend).not.toHaveBeenCalled();
    });

    test.each([["created", 2], ["captured", 0], ["refunded", 0]])("online payment that was %s before the message: %i emails", async (status, count) => {
        mockAdmin.client = {
            ...createFakeSupabase({
                payments: ok({ order_id: "o1", amount_paise: 100, payment_status: status }),
                orders: ok({ id: "o1", user_id: "u1", order_number: "JP2", total_paise: 100, payment_method: "online" }),
                profiles: [ok({ full_name: "Asha", email: "asha@example.com" }), staff],
                store_settings: ok(null)
            }),
            rpc: async () => ok("paid")
        };
        await handleEvent({ event: "payment.captured", payload: { payment: { entity: { id: "p", order_id: "r", amount: 100 } } } });
        await flush();
        expect(mockSend).toHaveBeenCalledTimes(count);
    });
});

describe("stock in the cart", () => {
    const line = { id: "l1", product_id: "p1", quantity: 2 };
    const inventory = (hand, reserved) => createFakeSupabase({ inventory: ok([{ product_id: "p1", quantity_on_hand: hand, quantity_reserved: reserved }]) });
    const user = () => createFakeSupabase({
        carts: ok({ id: "c1" }),
        cart_items: [ok(line), ok([line, { id: "l2", product_id: "p1", quantity: 1 }]), ok(line)]
    });

    test("more than the free stock is refused, counting other lines", async () => {
        mockAdmin.client = inventory(10, 6);
        await expect(cart.updateItemQuantity(user(), "u1", "l1", 4)).rejects.toMatchObject({ statusCode: 400, message: "Only 4 left in stock, and 1 already in your cart" });
        await expect(cart.updateItemQuantity(user(), "u1", "l1", 3)).resolves.toBeTruthy();
    });

    test("sold out is said plainly; lowering a quantity always works", async () => {
        mockAdmin.client = inventory(5, 5);
        await expect(cart.updateItemQuantity(user(), "u1", "l1", 3)).rejects.toMatchObject({ message: "This product is out of stock" });
        const lower = createFakeSupabase({ carts: ok({ id: "c1" }), cart_items: ok(line) });
        await expect(cart.updateItemQuantity(lower, "u1", "l1", 1)).resolves.toBeTruthy();
    });
});

describe("quote request files", () => {
    test.each([["part.zip", "application/zip", "application/octet-stream"], ["part.step", "model/step", "application/octet-stream"], ["plan.pdf", "application/pdf", "application/pdf"]])("%s", async (originalname, mimetype, stored) => {
        const upload = jest.fn(async () => ({ error: null }));
        const db = { ...createFakeSupabase({ service_requests: ok({ id: "r", title: "Part" }) }), storage: { from: () => ({ upload }) } };
        mockAdmin.client = createFakeSupabase();
        await createServiceRequest(db, { id: "u1", email: "a@b.co" }, { title: "Part", description: "x" }, { originalname, mimetype, buffer: Buffer.from("x"), size: 1 });
        expect(upload.mock.calls[0][2].contentType).toBe(stored);
    });
});

describe("large uploads", () => {
    const run = (length) => {
        const listeners = {};
        const res = { once: (name, fn) => { listeners[name] = fn; }, off: (name) => { delete listeners[name]; } };
        const next = jest.fn();
        limitUpload({ headers: { "content-length": String(length) } }, res, next);
        return { next, close: () => listeners.close?.() };
    };
    const MB = 1024 * 1024;

    test("over 60 MB is refused before it is read", () => {
        expect(run(61 * MB).next.mock.calls[0][0]).toMatchObject({ statusCode: 413 });
    });

    test("only two large ones at a time; the next starts when one ends", () => {
        const running = Array.from({ length: MAX_AT_ONCE }, () => run(20 * MB));
        const third = run(20 * MB);
        const gone = run(20 * MB);
        const small = run(1 * MB);
        expect(small.next).toHaveBeenCalledWith();
        expect(third.next).not.toHaveBeenCalled();
        gone.close(); // left while waiting: must not use up a place
        running[0].close();
        expect(third.next).toHaveBeenCalledWith();
        expect(gone.next).not.toHaveBeenCalled();
        running[1].close();
        third.close();
        const again = run(20 * MB);
        expect(again.next).toHaveBeenCalledWith();
        again.close();
    });
});

describe("invoices and GST", () => {
    const order = { id: "o", order_number: "JP1", total_paise: 11800, subtotal_paise: 11800, shipping_paise: 0, discount_paise: 0, order_items: [{ product_id: "p", product_name: "Vase", quantity: 1, unit_price_paise: 11800, line_total_paise: 11800 }] };

    test("the product's HSN is printed, else the default", () => {
        const products = { p: { specifications: [{ label: " HSN ", value: "3926" }] } };
        expect(buildInvoice(order, { defaultHsn: "9999" }, products).items[0].hsn).toBe("3926");
        expect(buildInvoice(order, { defaultHsn: "9999" }, { p: { specifications: [] } }).items[0].hsn).toBe("9999");
    });

    test("the saved invoice number, else one built from the order ID", () => {
        expect(buildInvoice(order, {}, {}, {}, "JP/26-27/00001").invoiceNumber).toBe("JP/26-27/00001");
        const number = (order_number, placed_at) => buildInvoice({ ...order, order_number, placed_at }, {}, {}).invoiceNumber;
        expect(number("JP270101-48213", "2027-01-01T06:00:00Z")).toBe("BILL/JP/26-27/270101-48213");
        // The financial year changes at midnight on 1 April, India time.
        expect(number("JP270331-00001", "2027-03-31T18:29:00Z")).toBe("BILL/JP/26-27/270331-00001");
        expect(number("JP270401-00002", "2027-03-31T18:30:00Z")).toBe("BILL/JP/27-28/270401-00002");
    });

    test("current GST rates only", () => {
        const save = (rate) => SETTINGS.business.sanitize({ businessName: "JP", gstRate: rate }).gstRate;
        expect([0, 5, 18, 40].map(save)).toEqual([0, 5, 18, 40]);
        expect(() => save(12)).toThrow("GST rate");
    });

    test.each([[{ gstin: "33ABCDE1234F1Z5", gstRate: 18 }, true], [{ gstin: "", gstRate: 18 }, false], [{ gstin: "33ABCDE1234F1Z5", gstRate: 0 }, false], [null, false]])("public GST flag %#", async (value, expected) => {
        mockAdmin.client = createFakeSupabase({ store_settings: ok(value && { value }) });
        const res = await request(express().use(promotions)).get("/store");
        expect(res.body.data).toEqual({ gstInvoices: expected });
    });
});

test("a Cash on Delivery maximum is saved with the payment methods", () => {
    const { sanitize } = SETTINGS.payment_methods;
    expect(sanitize({ methods: [], codMaxPaise: 500000 }).codMaxPaise).toBe(500000);
    expect(sanitize({ methods: [] }).codMaxPaise).toBe(0);
});

test("an invalid Authorization header does not skip the CSRF check", async () => {
    const app = express();
    app.use(csrfProtection({ isAllowedOrigin: () => true }));
    app.post("/", (req, res) => res.sendStatus(200));
    app.use(errorHandler);
    const send = (value) => request(app).post("/").set("Cookie", "jp_at=x").set("Authorization", value);
    expect((await send("nonsense")).status).toBe(403);
    expect((await send("Bearer ")).status).toBe(403);
    expect((await send("Bearer token")).status).toBe(200);
});

test("a price quote does not clear the shop cache", async () => {
    const app = express();
    app.use(clearCacheOnWrite);
    app.post(/.*/, (req, res) => res.sendStatus(200));
    const before = cacheStats().clears;
    await request(app).post("/checkout/quote");
    expect(cacheStats().clears).toBe(before);
    await request(app).post("/checkout/orders");
    expect(cacheStats().clears).toBe(before + 1);
});

test("an old quote request is not filed in the inbox again", async () => {
    const fake = createFakeSupabase({
        service_requests: ok([{ id: "r1", user_id: "u1", title: "Part" }]),
        contact_messages: ok([{ service_request_id: "r1" }]),
        profiles: ok([{ id: "u1", email: "a@b.co" }])
    });
    mockAdmin.client = fake;
    await engagement.listMessages(createFakeSupabase({ contact_messages: ok([]) }));
    expect(fake.calls.flatMap((call) => call.steps).some(([name]) => name === "insert")).toBe(false);
});
