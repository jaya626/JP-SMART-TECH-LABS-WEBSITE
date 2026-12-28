const crypto = require("crypto");
const express = require("express");
const request = require("supertest");

const SECRET = "test_secret_key";

// Razorpay keys for these tests only.
jest.mock("../../src/config/env", () => ({
    RAZORPAY_KEY_ID: "rzp_test_key",
    RAZORPAY_KEY_SECRET: "test_secret_key"
}));

const mockAdminRpc = jest.fn();
let mockPaymentStatus = "created";
jest.mock("../../src/database/supabase", () => ({
    supabaseAdmin: {
        rpc: (...args) => mockAdminRpc(...args),
        from: () => require("../seller/fakeSupabase").createFakeSupabase({ payments: { data: { payment_status: mockPaymentStatus }, error: null } }).from("payments")
    }
}));

const mockRazorpay = {
    orders: { create: jest.fn() },
    payments: { fetch: jest.fn(), capture: jest.fn() }
};
jest.mock("razorpay", () => jest.fn(() => mockRazorpay));

const checkout = require("../../src/modules/checkout/checkout.service");
const { placeOrderValidator, quoteValidator, verifyPaymentValidator } = require("../../src/modules/checkout/checkout.validators");

beforeAll(() => jest.spyOn(console, "error").mockImplementation(() => {}));
afterAll(() => console.error.mockRestore());
beforeEach(() => jest.clearAllMocks());

const sign = (orderId, paymentId) =>
    crypto.createHmac("sha256", SECRET).update(`${orderId}|${paymentId}`).digest("hex");

const UUID = "3f2b8c1e-7a4d-4e8b-9c2a-1d5e6f7a8b9c";

// A Supabase user client whose rpc() answers per function name.
const userClient = (answers) => ({
    rpc: jest.fn((name) => Promise.resolve(answers[name] || { data: null, error: null }))
});

describe("Checkout request validation", () => {
    const app = express();
    app.use(express.json());
    const echo = (req, res) => res.json({ body: req.body });
    app.post("/quote", quoteValidator, echo);
    app.post("/orders", placeOrderValidator, echo);
    app.post("/orders/:orderId/verify", verifyPaymentValidator, echo);

    test("accepts a COD order and upper-cases the coupon", async () => {
        const response = await request(app).post("/orders").send({ addressId: UUID, paymentMethod: "cod", couponCode: " save10 " });

        expect(response.statusCode).toBe(200);
        expect(response.body.body.couponCode).toBe("SAVE10");
    });

    test("ignores price fields sent by the browser", async () => {
        const response = await request(app).post("/orders").send({ addressId: UUID, paymentMethod: "cod", totalPaise: 1 });

        // Accepted, but nothing reads totalPaise: the database prices the cart.
        expect(response.statusCode).toBe(200);
    });

    test.each([
        [{ addressId: "nope", paymentMethod: "cod" }, "addressId"],
        [{ addressId: UUID, paymentMethod: "cheque" }, "paymentMethod"],
        [{ addressId: UUID, paymentMethod: "cod", notes: "x".repeat(501) }, "notes"]
    ])("rejects %p", async (body, field) => {
        const response = await request(app).post("/orders").send(body);

        expect(response.statusCode).toBe(400);
        expect(response.body.errors.map((error) => error.field)).toContain(field);
    });

    test("validates the PIN code on a quote", async () => {
        expect((await request(app).post("/quote").send({ postalCode: "600 001" })).body.body.postalCode).toBe("600001");
        expect((await request(app).post("/quote").send({ postalCode: "012345" })).statusCode).toBe(400);
    });

    test("requires a hex signature to verify a payment", async () => {
        const response = await request(app)
            .post(`/orders/${UUID}/verify`)
            .send({ razorpayOrderId: "order_1", razorpayPaymentId: "pay_1", razorpaySignature: "not-hex" });

        expect(response.statusCode).toBe(400);
    });
});

describe("Razorpay signature", () => {
    test("accepts Razorpay's signature and rejects tampering", () => {
        const signature = sign("order_1", "pay_1");

        expect(checkout.isValidSignature("order_1", "pay_1", signature, SECRET)).toBe(true);
        expect(checkout.isValidSignature("order_1", "pay_2", signature, SECRET)).toBe(false);
        expect(checkout.isValidSignature("order_1", "pay_1", signature.slice(0, -2), SECRET)).toBe(false);
        expect(checkout.isValidSignature("order_1", "pay_1", signature, "")).toBe(false);
    });
});

describe("Placing orders", () => {
    const order = { order_id: UUID, order_number: "JP261208-00001", payment_method: "cod", total_paise: 50000 };

    test("COD: returns the database order with no payment step", async () => {
        const supabase = userClient({ place_order: { data: order, error: null } });

        const result = await checkout.placeOrder(supabase, {}, { addressId: UUID, paymentMethod: "cod" });

        expect(result).toMatchObject({ order_number: "JP261208-00001", payment: null });
        expect(supabase.rpc).toHaveBeenCalledWith("place_order", expect.objectContaining({ p_payment_method: "cod" }));
        expect(mockRazorpay.orders.create).not.toHaveBeenCalled();
    });

    test("turns a database checkout error into a 400 for the customer", async () => {
        const supabase = userClient({ place_order: { data: null, error: { code: "P0001", message: "Only 2 of Gear left in stock." } } });

        await expect(checkout.placeOrder(supabase, {}, { addressId: UUID, paymentMethod: "cod" }))
            .rejects.toMatchObject({ statusCode: 400, message: "Only 2 of Gear left in stock." });
    });

    test("explains when the checkout migration is missing", async () => {
        const supabase = userClient({ checkout_quote: { data: null, error: { code: "PGRST202", message: "Could not find the function" } } });

        await expect(checkout.getQuote(supabase, {})).rejects.toMatchObject({ statusCode: 503 });
    });

    test("online: opens a Razorpay order for the database total", async () => {
        const supabase = userClient({ place_order: { data: { ...order, payment_method: "online" }, error: null } });
        mockRazorpay.orders.create.mockResolvedValue({ id: "order_rzp_1" });
        mockAdminRpc.mockResolvedValue({ error: null });

        const result = await checkout.placeOrder(supabase, { name: "Asha", email: "a@example.com" }, { addressId: UUID, paymentMethod: "online" });

        expect(mockRazorpay.orders.create).toHaveBeenCalledWith(expect.objectContaining({ amount: 50000, currency: "INR", receipt: "JP261208-00001" }));
        expect(mockAdminRpc).toHaveBeenCalledWith("attach_razorpay_order", { p_order_id: UUID, p_razorpay_order_id: "order_rzp_1", p_amount_paise: 50000 });
        expect(result.payment).toMatchObject({ key_id: "rzp_test_key", razorpay_order_id: "order_rzp_1", amount_paise: 50000 });
    });

    test("online: cancels the order if Razorpay is unreachable", async () => {
        const supabase = userClient({ place_order: { data: { ...order, payment_method: "online" }, error: null } });
        mockRazorpay.orders.create.mockRejectedValue(new Error("network"));

        await expect(checkout.placeOrder(supabase, {}, { addressId: UUID, paymentMethod: "online" })).rejects.toMatchObject({ statusCode: 502 });
        expect(supabase.rpc).toHaveBeenCalledWith("cancel_unpaid_order", { p_order_id: UUID });
    });
});

describe("Verifying online payments", () => {
    const body = (overrides = {}) => ({
        razorpayOrderId: "order_rzp_1",
        razorpayPaymentId: "pay_1",
        razorpaySignature: sign("order_rzp_1", "pay_1"),
        ...overrides
    });

    test("confirms a captured payment", async () => {
        mockRazorpay.payments.fetch.mockResolvedValue({ id: "pay_1", order_id: "order_rzp_1", status: "captured", method: "upi", amount: 50000 });
        mockAdminRpc.mockResolvedValue({ data: "paid", error: null });

        await expect(checkout.verifyPayment("user-1", UUID, body())).resolves.toMatchObject({ payment_status: "paid" });
        expect(mockAdminRpc).toHaveBeenCalledWith("confirm_razorpay_payment", expect.objectContaining({
            p_order_id: UUID, p_user_id: "user-1", p_razorpay_payment_id: "pay_1", p_payment_method: "upi"
        }));
    });

    test("captures an authorised payment first", async () => {
        mockRazorpay.payments.fetch.mockResolvedValue({ id: "pay_1", order_id: "order_rzp_1", status: "authorized", amount: 50000, currency: "INR" });
        mockRazorpay.payments.capture.mockResolvedValue({ id: "pay_1", order_id: "order_rzp_1", status: "captured", method: "card", amount: 50000 });
        mockAdminRpc.mockResolvedValue({ data: "paid", error: null });

        await checkout.verifyPayment("user-1", UUID, body());
        expect(mockRazorpay.payments.capture).toHaveBeenCalledWith("pay_1", 50000, "INR");
    });

    test("rejects a forged signature without touching the order", async () => {
        await expect(checkout.verifyPayment("user-1", UUID, body({ razorpaySignature: sign("order_rzp_1", "pay_other") })))
            .rejects.toMatchObject({ statusCode: 400 });
        expect(mockAdminRpc).not.toHaveBeenCalled();
    });

    test("rejects a payment made for a different Razorpay order", async () => {
        mockRazorpay.payments.fetch.mockResolvedValue({ id: "pay_1", order_id: "order_other", status: "captured" });

        await expect(checkout.verifyPayment("user-1", UUID, body())).rejects.toMatchObject({ statusCode: 400 });
        expect(mockAdminRpc).not.toHaveBeenCalled();
    });

    test("flags a payment that arrived after the order was cancelled", async () => {
        mockRazorpay.payments.fetch.mockResolvedValue({ id: "pay_1", order_id: "order_rzp_1", status: "captured", method: "upi" });
        mockAdminRpc.mockResolvedValue({ data: "cancelled", error: null });

        await expect(checkout.verifyPayment("user-1", UUID, body())).rejects.toMatchObject({ statusCode: 409 });
    });
});
