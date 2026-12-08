const express = require("express");
const request = require("supertest");

const {
    createCouponValidator,
    updateCustomRequestValidator,
    createExpenseValidator,
    createZoneValidator,
    updateSellerProfileValidator,
    analyticsValidator,
    adjustStockValidator
} = require("../../src/modules/seller/seller.validators");

const app = express();
app.use(express.json());

const echo = (req, res) => res.status(200).json({ body: req.body });

app.post("/coupons", createCouponValidator, echo);
app.patch("/custom-requests/:requestId", updateCustomRequestValidator, echo);
app.post("/expenses", createExpenseValidator, echo);
app.post("/zones", createZoneValidator, echo);
app.patch("/profile", updateSellerProfileValidator, echo);
app.get("/analytics", analyticsValidator, (req, res) => res.status(200).json({ ok: true }));
app.post("/inventory/:productId/adjust", adjustStockValidator, echo);

const UUID = "3f2b8c1e-7a4d-4e8b-9c2a-1d5e6f7a8b9c";

const fieldsOf = (response) => (response.body.errors || []).map((error) => error.field);

describe("Coupon validation", () => {
    const coupon = { code: "save10", discountType: "percentage", discountValue: 1000 };

    test("accepts a percentage coupon and upper-cases the code", async () => {
        const response = await request(app).post("/coupons").send(coupon);

        expect(response.statusCode).toBe(200);
        expect(response.body.body.code).toBe("SAVE10");
    });

    test("rejects a percentage over 100% (10000 basis points)", async () => {
        const response = await request(app).post("/coupons").send({ ...coupon, discountValue: 10001 });

        expect(response.statusCode).toBe(400);
        expect(fieldsOf(response)).toContain("discountValue");
    });

    test("allows a fixed discount above 10000 paise", async () => {
        const response = await request(app)
            .post("/coupons")
            .send({ ...coupon, discountType: "fixed", discountValue: 50000 });

        expect(response.statusCode).toBe(200);
    });

    test("rejects an expiry before the start date", async () => {
        const response = await request(app).post("/coupons").send({
            ...coupon,
            startsAt: "2026-12-10T00:00:00.000Z",
            expiresAt: "2026-12-01T00:00:00.000Z"
        });

        expect(response.statusCode).toBe(400);
        expect(fieldsOf(response)).toContain("expiresAt");
    });

    test.each(["ab", "has space", "x".repeat(31)])("rejects the code %p", async (code) => {
        const response = await request(app).post("/coupons").send({ ...coupon, code });

        expect(response.statusCode).toBe(400);
    });
});

describe("Custom request validation", () => {
    test("accepts a quotation and converts amounts to integers", async () => {
        const response = await request(app)
            .patch(`/custom-requests/${UUID}`)
            .send({ status: "quoted", quotation: { printCostPaise: "120000", materialCostPaise: 50000, deliveryChargePaise: 0 } });

        expect(response.statusCode).toBe(200);
        expect(response.body.body.quotation.printCostPaise).toBe(120000);
    });

    test("rejects negative quotation amounts", async () => {
        const response = await request(app)
            .patch(`/custom-requests/${UUID}`)
            .send({ quotation: { printCostPaise: -1 } });

        expect(response.statusCode).toBe(400);
    });

    test("rejects an unknown status and a bad request id", async () => {
        const badStatus = await request(app).patch(`/custom-requests/${UUID}`).send({ status: "printing" });
        const badId = await request(app).patch("/custom-requests/123").send({ status: "quoted" });

        expect(badStatus.statusCode).toBe(400);
        expect(badId.statusCode).toBe(400);
    });
});

describe("Expense validation", () => {
    const expense = { category: "Rent", description: "December rent", amountPaise: 1500000, expenseDate: "2026-12-01" };

    test("accepts a valid expense", async () => {
        const response = await request(app).post("/expenses").send(expense);
        expect(response.statusCode).toBe(200);
    });

    test.each([
        ["category", "Holiday"],
        ["amountPaise", 0],
        ["expenseDate", "01/12/2026"]
    ])("rejects an invalid %s", async (field, value) => {
        const response = await request(app).post("/expenses").send({ ...expense, [field]: value });

        expect(response.statusCode).toBe(400);
        expect(fieldsOf(response)).toContain(field);
    });
});

describe("Delivery zone validation", () => {
    const zone = { name: "Chennai", matchType: "pincode_prefix", matchValue: "600", chargePaise: 4000, minDays: 1, maxDays: 3 };

    test("accepts a PIN prefix zone", async () => {
        const response = await request(app).post("/zones").send(zone);
        expect(response.statusCode).toBe(200);
    });

    test("rejects a malformed PIN code", async () => {
        const response = await request(app)
            .post("/zones")
            .send({ ...zone, matchType: "pincode", matchValue: "60001" });

        expect(response.statusCode).toBe(400);
        expect(fieldsOf(response)).toContain("matchValue");
    });

    test("rejects max days below min days", async () => {
        const response = await request(app).post("/zones").send({ ...zone, minDays: 5, maxDays: 2 });

        expect(response.statusCode).toBe(400);
        expect(fieldsOf(response)).toContain("maxDays");
    });
});

describe("Seller profile, analytics and stock validation", () => {
    test("strips spaces and dashes from the phone number", async () => {
        const response = await request(app)
            .patch("/profile")
            .send({ fullName: "Store Owner", phone: "+91 98765-43210" });

        expect(response.statusCode).toBe(200);
        expect(response.body.body.phone).toBe("+919876543210");
    });

    test("rejects an unknown analytics period", async () => {
        const good = await request(app).get("/analytics?period=weekly");
        const bad = await request(app).get("/analytics?period=daily");

        expect(good.statusCode).toBe(200);
        expect(bad.statusCode).toBe(400);
    });

    test("rejects a stock adjustment without a valid product id", async () => {
        const response = await request(app).post("/inventory/not-a-uuid/adjust").send({ mode: "add", quantity: 1 });

        expect(response.statusCode).toBe(400);
    });
});
