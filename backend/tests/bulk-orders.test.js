// Bulk orders of several shop products, and reference files sent with requests.

const mockAdmin = { client: null };
jest.mock("../src/database/supabase", () => ({
    supabaseAdmin: { from: (table) => mockAdmin.client.from(table), rpc: (...args) => mockAdmin.client.rpc(...args) },
    createSupabaseAuthClient: jest.fn(),
    createSupabaseUserClient: jest.fn()
}));
jest.mock("../src/services/email.service", () => ({ isEmailConfigured: () => false, sendNotificationEmail: jest.fn() }));

const express = require("express");
const request = require("supertest");
const { createFakeSupabase } = require("./seller/fakeSupabase");
const validateRequest = require("../src/middleware/validateRequest");
const errorHandler = require("../src/middleware/errorHandler");
const { createServiceRequestValidator } = require("../src/modules/services/serviceRequest.validators");
const { createServiceRequest } = require("../src/modules/services/serviceRequest.service");
const { ALLOWED_EXTENSIONS } = require("../src/modules/services/serviceRequest.upload");
const { matchesSignature } = require("../src/utils/fileSignature");
const { buildCustomInvoice } = require("../src/services/invoice.service");

const A = "aaaaaaaa-1111-4111-8111-111111111111";
const B = "bbbbbbbb-1111-4111-8111-111111111111";
const ok = (data) => ({ data, error: null });

beforeEach(() => jest.spyOn(console, "error").mockImplementation(() => {}));
afterEach(() => console.error.mockRestore());

describe("what a bulk request may contain", () => {
    const app = express();
    app.use(express.json());
    app.post("/", createServiceRequestValidator, validateRequest, (req, res) => res.json(req.body));
    app.use(errorHandler);
    const send = (body) => request(app).post("/").send({
        title: "Bulk order", description: "Keychains for our college", service: "bulk-order", phone: "9876543210", quantity: 20, ...body
    });
    const items = (...list) => JSON.stringify(list.map(([productId, quantity]) => ({ productId, quantity })));

    test("several products", async () => {
        const res = await send({ items: items([A.toUpperCase(), 20], [B, 150]) });
        expect(res.status).toBe(200);
        expect(res.body.items).toEqual([{ productId: A, quantity: 20 }, { productId: B, quantity: 150 }]);
    });

    test.each([
        ["fewer than 20 pieces", { items: items([A, 19]) }],
        ["the same product twice", { items: items([A, 20], [A, 30]) }],
        ["an id that is not a product", { items: items(["x", 20]) }],
        ["no products", { items: "[]" }],
        ["broken text", { items: "{" }],
        ["products in another kind of request", { service: "3d-model-printing", items: items([A, 20]) }],
        ["a script link", { referenceLink: "javascript:alert(1)" }],
        ["a link without https", { referenceLink: "example.com/video" }]
    ])("refuses %s", async (_, body) => expect((await send(body)).status).toBe(400));

    test("a link to a video", async () => {
        expect((await send({ referenceLink: "https://youtu.be/abc" })).status).toBe(200);
    });
});

describe("the bulk offer", () => {
    const products = [
        { id: A, name: "Dragon", base_price_paise: 50000, sale_price_paise: 40000 },
        { id: B, name: "Keychain", base_price_paise: 10000, sale_price_paise: null }
    ];
    const input = (...items) => ({ title: "Bulk order: 2 products", description: "x", service: "bulk-order", estimatePaise: 1, items });

    test("prices and discounts come from the shop, not the browser", async () => {
        mockAdmin.client = createFakeSupabase({
            products: ok(products),
            store_settings: ok({ value: { bulkTiers: [{ minQty: 10, percent: 5 }, { minQty: 100, percent: 15 }] } })
        });
        const db = createFakeSupabase({ service_requests: ok({ id: "r", title: "Bulk" }) });
        await createServiceRequest(db, { id: "u1", email: "a@b.co" }, input({ productId: A, quantity: 20, pricePaise: 1 }, { productId: B, quantity: 100 }), null);

        const saved = db.calls.flatMap((call) => JSON.stringify(call)).find((text) => text.includes("requirements"));
        expect(saved).toContain('"discountPercent":5,"totalPaise":760000');
        expect(saved).toContain('"discountPercent":15,"totalPaise":850000');
        expect(saved).toContain('"quantity":120');
    });

    test("a product that is gone stops the request", async () => {
        mockAdmin.client = createFakeSupabase({ products: ok([products[0]]), store_settings: ok(null) });
        await expect(createServiceRequest(createFakeSupabase(), { id: "u1" }, input({ productId: B, quantity: 20 }), null))
            .rejects.toMatchObject({ statusCode: 400 });
    });
});

describe("reference files", () => {
    const file = (originalname, bytes) => ({ originalname, buffer: Buffer.from(bytes) });
    const mp4 = [0, 0, 0, 24, ...Buffer.from("ftypisom")];

    test("videos and G-code can be sent", () => {
        expect([...ALLOWED_EXTENSIONS]).toEqual(expect.arrayContaining([".mp4", ".mov", ".webm", ".gcode", ".stl", ".jpg"]));
        expect(matchesSignature(file("clip.mp4", mp4))).toBe(true);
        expect(matchesSignature(file("part.gcode", "; layer 1\nG28\n"))).toBe(true);
    });

    test("a renamed program is refused", () => {
        expect(matchesSignature(file("clip.mp4", "MZ program"))).toBe(false);
        expect(matchesSignature(file("part.gcode", [0x4d, 0x5a, 0, 0]))).toBe(false);
    });
});

describe("bills and quotations of these requests", () => {
    const issuer = { legalName: "JP", address: "", gstin: "", gstRate: 0 };
    const row = (title, requirements) => ({
        id: "r", request_number: "CR-270101-48213", title, status: "quoted",
        quoted_price_paise: 100000, quoted_at: "2027-01-01T10:00:00Z", requirements
    });

    test("photos and videos are not counted as printed parts", () => {
        const { items: [item] } = buildCustomInvoice(row("Phone stand", {
            quantity: 30, files: [{ name: "photo.jpg" }, { name: "clip.mp4" }]
        }), issuer);
        expect(item.parts).toEqual([]);
        expect(item.quantity).toBe(30);
        expect(item.name).toBe("Phone stand");
    });

    test("every product of a bulk order is named, without print wastage", () => {
        const { items: [item] } = buildCustomInvoice(row("Bulk order: 2 products", {
            quantity: 70,
            bulk: { productId: A, items: [{ productId: A, name: "Dragon", quantity: 20 }, { productId: B, name: "Keychain", quantity: 50 }] }
        }), issuer, { quotation: true });
        expect(item.name).toBe("Dragon x 20, Keychain x 50");
        expect(item.quantity).toBe(70);
        expect(item.wastagePercent).toBeUndefined();
    });
});
