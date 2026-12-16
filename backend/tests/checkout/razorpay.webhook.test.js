const crypto = require("crypto");
const express = require("express");
const request = require("supertest");

const WEBHOOK_SECRET = "whsec_test";

jest.mock("../../src/config/env", () => ({ RAZORPAY_WEBHOOK_SECRET: "whsec_test" }));

// Rows returned by supabaseAdmin.from(table)...maybeSingle(), per table.
const mockRows = {};
const mockRpc = jest.fn();
jest.mock("../../src/database/supabase", () => ({
    supabaseAdmin: {
        from: (table) => {
            const chain = {
                select: () => chain,
                eq: () => chain,
                maybeSingle: () => Promise.resolve(mockRows[table] || { data: null, error: null })
            };
            return chain;
        },
        rpc: (...args) => mockRpc(...args)
    }
}));

const { router, isValidWebhookSignature } = require("../../src/modules/checkout/razorpay.webhook");

const app = express();
app.use("/webhook", router);
app.use(express.json());

const sign = (body) => crypto.createHmac("sha256", WEBHOOK_SECRET).update(body).digest("hex");

const capturedEvent = (overrides = {}) => JSON.stringify({
    event: "payment.captured",
    payload: {
        payment: {
            entity: { id: "pay_1", order_id: "order_rzp_1", amount: 49900, method: "upi", vpa: "a@upi", ...overrides }
        }
    }
});

const post = (body, signature = sign(body)) =>
    request(app)
        .post("/webhook")
        .set("Content-Type", "application/json")
        .set("X-Razorpay-Signature", signature)
        .send(body);

beforeAll(() => jest.spyOn(console, "error").mockImplementation(() => {}));
afterAll(() => console.error.mockRestore());
beforeEach(() => {
    jest.clearAllMocks();
    mockRows.payments = { data: { order_id: "ord-1", amount_paise: 49900 }, error: null };
    mockRows.orders = { data: { id: "ord-1", user_id: "user-1" }, error: null };
    mockRpc.mockResolvedValue({ data: "paid", error: null });
});

describe("Razorpay webhook signature", () => {
    test("accepts the HMAC of the raw body", () => {
        const body = Buffer.from(capturedEvent());
        expect(isValidWebhookSignature(body, sign(body))).toBe(true);
    });

    test("rejects a wrong or missing signature", () => {
        const body = Buffer.from(capturedEvent());
        expect(isValidWebhookSignature(body, "0".repeat(64))).toBe(false);
        expect(isValidWebhookSignature(body, undefined)).toBe(false);
    });

    test("returns 400 and changes nothing when the signature is wrong", async () => {
        const response = await post(capturedEvent(), "bad");

        expect(response.statusCode).toBe(400);
        expect(mockRpc).not.toHaveBeenCalled();
    });
});

describe("Razorpay webhook events", () => {
    test("payment.captured marks the order paid", async () => {
        const response = await post(capturedEvent());

        expect(response.statusCode).toBe(200);
        expect(response.body.outcome).toBe("paid");
        expect(mockRpc).toHaveBeenCalledWith("confirm_razorpay_payment", expect.objectContaining({
            p_order_id: "ord-1",
            p_user_id: "user-1",
            p_razorpay_order_id: "order_rzp_1",
            p_razorpay_payment_id: "pay_1",
            p_payment_method: "upi"
        }));
    });

    test("other events are acknowledged and ignored", async () => {
        const response = await post(JSON.stringify({ event: "refund.created", payload: {} }));

        expect(response.statusCode).toBe(200);
        expect(response.body.outcome).toBe("ignored");
        expect(mockRpc).not.toHaveBeenCalled();
    });

    test("a payment for an order we do not know is ignored", async () => {
        mockRows.payments = { data: null, error: null };
        const response = await post(capturedEvent());

        expect(response.body.outcome).toBe("unknown order");
        expect(mockRpc).not.toHaveBeenCalled();
    });

    test("a different amount does not mark the order paid", async () => {
        const response = await post(capturedEvent({ amount: 100 }));

        expect(response.body.outcome).toBe("amount mismatch");
        expect(mockRpc).not.toHaveBeenCalled();
    });

    test("a database failure returns 500 so Razorpay retries", async () => {
        mockRpc.mockResolvedValue({ data: null, error: { code: "XX000", message: "down" } });
        const response = await post(capturedEvent());

        expect(response.statusCode).toBe(500);
    });
});
