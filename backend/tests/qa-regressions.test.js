// Regressions found in the full QA pass of December 2026.

const mockAdmin = { client: null };
jest.mock("../src/database/supabase", () => ({
    supabaseAdmin: { from: (table) => mockAdmin.client.from(table) },
    createSupabaseAuthClient: jest.fn(),
    createSupabaseUserClient: jest.fn()
}));
const mockNotify = jest.fn();
jest.mock("../src/services/orderEmails", () => ({ notifyOrderStatus: mockNotify, notifyRefund: jest.fn() }));

const express = require("express");
const request = require("supertest");
const { createFakeSupabase } = require("./seller/fakeSupabase");
const sales = require("../src/modules/seller/seller.sales.service");
const products = require("../src/modules/products/product.service");
const { listProductsValidator } = require("../src/modules/products/product.validators");
const { upload } = require("../src/middleware/upload");
const errorHandler = require("../src/middleware/errorHandler");

const ok = (data, extra = {}) => ({ data, error: null, ...extra });
const steps = (call, name) => call.steps.filter(([step]) => step === name).map(([, ...args]) => args);
const now = () => new Date().toISOString();

const order = (id, paymentStatus, status = "delivered") => ({
    id, order_number: `JP-${id}`, status, payment_status: paymentStatus,
    subtotal_paise: 10000, discount_paise: 0, shipping_paise: 0, tax_paise: 0, total_paise: 10000,
    placed_at: now(), order_items: []
});

describe("refunds in the seller's figures", () => {
    test("a fully refunded order nets to zero, not to a loss", async () => {
        mockAdmin.client = createFakeSupabase({ products: ok([]) });
        const client = createFakeSupabase({
            orders: ok([order("a", "refunded")]),
            refunds: ok([{ id: "r", amount_paise: 10000, refund_status: "processed", processed_at: now(), payments: { orders: {} } }]),
            business_expenses: ok([])
        });
        const { totals, series } = await sales.getAnalytics(client, { period: "monthly" });
        expect(totals.revenue_paise).toBe(0);
        expect(series[series.length - 1].revenue_paise).toBe(0);
    });

    test("a refund on a cancelled order is not subtracted from other sales", async () => {
        mockAdmin.client = createFakeSupabase({ products: ok([]) });
        const client = createFakeSupabase({
            orders: ok([order("a", "refunded", "cancelled"), order("b", "paid")]),
            refunds: ok([{
                id: "r", amount_paise: 10000, refund_status: "processed", processed_at: now(),
                payments: { orders: { order_number: "JP-a", status: "cancelled" } }
            }]),
            business_expenses: ok([])
        });
        const { totals, refunds } = await sales.getAnalytics(client, { period: "monthly" });
        expect(totals.revenue_paise).toBe(10000);
        expect(refunds).toHaveLength(1);
    });

    test("money collected includes payments refunded later, and the fee is counted once", async () => {
        mockAdmin.client = createFakeSupabase({ profiles: ok([]) });
        const client = createFakeSupabase({
            payments: ok([
                { id: "1", amount_paise: 10000, payment_status: "captured", gateway_metadata: { fee: 236, tax: 36 }, refunds: [] },
                { id: "2", amount_paise: 5000, payment_status: "refunded", refunds: [{ amount_paise: 5000, refund_status: "processed" }] }
            ])
        });
        const { summary } = await sales.listPayments(client);
        expect(summary).toMatchObject({ collected_paise: 15000, refunded_paise: 5000, fees_paise: 236, successful: 2 });
    });
});

describe("seller cancelling a paid order", () => {
    test.each([["paid", true], ["pending", false]])("payment %s: refund due is %s in the email", async (paymentStatus, due) => {
        mockNotify.mockClear();
        mockAdmin.client = createFakeSupabase({ profiles: ok([]) });
        const row = order("a", paymentStatus, "confirmed");
        const client = createFakeSupabase({ orders: [ok(row), ok([row]), ok(row)], order_status_history: ok(null) });
        await sales.updateOrderStatus(client, "seller", "a", { status: "cancelled", cancellationReason: "Out of stock" });
        expect(mockNotify.mock.calls[0][3].refundDue).toBe(due);
    });
});

describe("reports use Indian time", () => {
    test("1 January 2 am in India belongs to January", () => {
        const buckets = sales.buildBuckets("monthly", new Date("2026-12-31T20:30:00Z"));
        expect(buckets[11].from.toISOString()).toBe("2026-12-31T18:30:00.000Z");
        expect(buckets[11].label).toMatch(/Jan/);
    });
    test("weeks start on Monday and years on 1 January, Indian time", () => {
        const at = new Date("2026-12-31T20:30:00Z"); // Friday 1 January 2027 in India
        expect(sales.buildBuckets("weekly", at)[11].from.toISOString()).toBe("2026-12-27T18:30:00.000Z");
        expect(sales.buildBuckets("yearly", at)[4]).toMatchObject({ label: "2027", from: new Date("2026-12-31T18:30:00Z") });
    });
});

describe("product list", () => {
    test("a page past the end is empty and still tells the total", async () => {
        mockAdmin.client = createFakeSupabase({
            products: [{ data: null, error: { code: "PGRST103" } }, ok([], { count: 16 })]
        });
        await expect(products.getProducts({ page: 99, limit: 12 })).resolves.toEqual({
            products: [], pagination: { page: 99, limit: 12, total: 16, totalPages: 2 }
        });
    });

    test("sorts by the selling price, or the base price before migration 042", async () => {
        const fake = createFakeSupabase({
            products: [{ data: null, error: { code: "42703", message: "column products.selling_price_paise does not exist" } }, ok([], { count: 0 })]
        });
        mockAdmin.client = fake;
        await products.getProducts({ sort: "price_asc" });
        expect(fake.calls.map((call) => steps(call, "order")[0][0])).toEqual(["selling_price_paise", "base_price_paise"]);
    });

    const app = express();
    app.get("/", listProductsValidator, (req, res) => res.json({}));
    test.each(["search=a&search=b", "minPrice=1&minPrice=2", "maxPrice=99999999999999999999", "page=999999999999"])(
        "refuses ?%s with 400", async (query) => {
            expect((await request(app).get(`/?${query}`)).status).toBe(400);
        }
    );
    test.each(["newest", "oldest", "price_asc", "price_desc", "name_asc", "name_desc"])("accepts sort=%s", async (sort) => {
        expect((await request(app).get(`/?sort=${sort}`)).status).toBe(200);
    });
    test.each([["oldest", "created_at", true], ["name_desc", "name", false]])("sort=%s", async (sort, column, ascending) => {
        mockAdmin.client = createFakeSupabase({ products: ok([], { count: 0 }) });
        await products.getProducts({ sort });
        expect(steps(mockAdmin.client.calls[0], "order")[0]).toEqual([column, { ascending }]);
    });
    test("refuses an unknown sort", async () => {
        expect((await request(app).get("/?sort=random")).status).toBe(400);
    });
    test("accepts normal filters", async () => {
        expect((await request(app).get("/?search=lamp&page=2&limit=12&sort=price_asc&minPrice=0&maxPrice=500000")).status).toBe(200);
    });
});

describe("editing a product", () => {
    test("keeps its own SKU and the extra price of materials that stay", async () => {
        const fake = createFakeSupabase({
            products: [ok({ id: "p", base_price_paise: 100, sale_price_paise: null }), ok([]), ok(null), ok({ id: "p" })],
            materials: ok([{ id: "m1" }, { id: "m2" }]),
            product_materials: [ok([{ material_id: "m1", is_active: true }, { material_id: "old", is_active: true }]), ok(null)]
        });
        mockAdmin.client = fake;
        await products.updateProduct("p", { sku: "JP-1", materialIds: ["m1", "m2"] });

        const [, skuCheck, save] = fake.calls.filter((call) => call.table === "products");
        expect(steps(skuCheck, "neq")).toEqual([["id", "p"]]);
        expect(steps(save, "update")[0][0].sku).toBe("JP-1");

        const materials = fake.calls.filter((call) => call.table === "product_materials");
        expect(materials.flatMap((call) => steps(call, "insert"))).toEqual([[[{ product_id: "p", material_id: "m2" }]]]);
        const removal = materials.find((call) => steps(call, "delete").length);
        expect(steps(removal, "in")).toEqual([["material_id", ["old"]]]);
    });
});

describe("rejected uploads", () => {
    const app = express();
    app.post("/", upload.array("images", 5), (req, res) => res.json({}));
    app.use(errorHandler);
    test("a file over the limit is a 400 with a clear message", async () => {
        const response = await request(app).post("/")
            .attach("images", Buffer.alloc(5 * 1024 * 1024 + 1), { filename: "a.png", contentType: "image/png" });
        expect(response.status).toBe(400);
        expect(response.body.message).toBe("The file is too large");
    });
});

describe("creating a product", () => {
    test("leaves the product ID to the database", async () => {
        const fake = createFakeSupabase({
            categories: ok({ id: "c", is_active: true }),
            products: [ok([]), ok({ id: "p", sku: "JP70100001" })]
        });
        mockAdmin.client = fake;
        const created = await products.createProduct({
            name: "Lamp", categoryId: "c", basePricePaise: 100, sku: "JP2026PLA12BLK3101"
        });

        const insert = fake.calls.flatMap((call) => call.table === "products" ? steps(call, "insert") : [])[0][0];
        expect(insert).not.toHaveProperty("sku");
        expect(insert.slug).toBe("lamp");
        expect(created.sku).toBe("JP70100001");
    });
});
