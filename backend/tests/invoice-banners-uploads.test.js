// Invoices and parcel labels, home page offer banners, upload content
// checks and the bulk order minimum.

const express = require("express");
const request = require("supertest");

// ---------- Supabase mock (service role) ----------

let mockAdminTables = {};
let mockRpc = jest.fn();

const chain = (result) => {
    const builder = {
        select: () => builder,
        eq: () => builder,
        in: () => Promise.resolve(result),
        order: () => builder,
        limit: () => builder,
        maybeSingle: () => Promise.resolve(result),
        then: (resolve, reject) => Promise.resolve(result).then(resolve, reject)
    };
    return builder;
};

jest.mock("../src/database/supabase", () => ({
    supabaseAdmin: {
        from: jest.fn((table) => chain(mockAdminTables[table] || { data: [], error: null })),
        rpc: (...args) => mockRpc(...args),
        storage: {
            from: jest.fn(() => ({
                getPublicUrl: (path) => ({ data: { publicUrl: `https://cdn.test/promo-banners/${path}` } }),
                upload: jest.fn().mockResolvedValue({ error: null }),
                remove: jest.fn().mockResolvedValue({ error: null }),
                createSignedUrl: (path) => Promise.resolve({ data: { signedUrl: `https://signed.test/${path}` }, error: null })
            }))
        }
    },
    createSupabaseAuthClient: jest.fn(),
    createSupabaseUserClient: jest.fn()
}));

const { matchesSignature, verifyFileSignatures } = require("../src/utils/fileSignature");
const invoice = require("../src/services/invoice.service");
const { listPublicBanners, toRow } = require("../src/modules/seller/seller.banners.service");
const { createBannerValidator } = require("../src/modules/seller/seller.validators");
const { createServiceRequestValidator } = require("../src/modules/services/serviceRequest.validators");
const errorHandler = require("../src/middleware/errorHandler");

beforeEach(() => {
    mockAdminTables = {};
    mockRpc = jest.fn();
    jest.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => console.error.mockRestore());

// ==========================================
// UPLOAD CONTENT CHECKS
// ==========================================

describe("file signatures", () => {
    const file = (name, bytes) => ({ originalname: name, buffer: Buffer.from(bytes) });

    test.each([
        ["photo.jpg", [0xff, 0xd8, 0xff, 0xe0, 0, 0]],
        ["photo.png", [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]],
        ["photo.webp", [...Buffer.from("RIFF"), 0, 0, 0, 0, ...Buffer.from("WEBP")]],
        ["spec.pdf", [...Buffer.from("%PDF-1.7")]],
        ["model.3mf", [0x50, 0x4b, 0x03, 0x04, 0]],
        ["part.stl", [...Buffer.from("solid part\nfacet normal 0 0 1\nendsolid")]],
        ["part.step", [...Buffer.from("ISO-10303-21;\nHEADER;")]],
        ["clip.mp4", [0, 0, 0, 0x18, ...Buffer.from("ftypmp42")]]
    ])("accepts a real %s", (name, bytes) => {
        expect(matchesSignature(file(name, bytes))).toBe(true);
    });

    test("accepts a binary STL whose size matches its triangle count", () => {
        const buffer = Buffer.alloc(84 + 2 * 50);
        buffer.writeUInt32LE(2, 80);
        expect(matchesSignature({ originalname: "bracket.stl", buffer })).toBe(true);
    });

    test.each([
        ["script.jpg", "#!/bin/sh\nrm -rf /"],
        ["page.png", "<html><script>alert(1)</script></html>"],
        ["virus.stl", "MZ\u0000\u0000binary"],
        ["photo.gif", "GIF89a"]
    ])("rejects %s whose contents do not match", (name, contents) => {
        expect(matchesSignature(file(name, [...Buffer.from(contents)]))).toBe(false);
    });

    test("middleware returns 400 for a renamed file", async () => {
        const app = express();
        app.post("/upload", (req, res, next) => {
            req.file = { originalname: "logo.png", buffer: Buffer.from("not an image") };
            next();
        }, verifyFileSignatures, (req, res) => res.json({ ok: true }));
        app.use(errorHandler);

        const response = await request(app).post("/upload");
        expect(response.status).toBe(400);
        expect(response.body.message).toMatch(/not a valid PNG file/);
    });
});

// ==========================================
// INVOICE MATHS
// ==========================================

describe("invoice amounts", () => {
    test("writes amounts in Indian words", () => {
        expect(invoice.numberToWords(1011)).toBe("One Thousand Eleven");
        expect(invoice.numberToWords(250000)).toBe("Two Lakh Fifty Thousand");
        expect(invoice.numberToWords(12345678)).toBe("One Crore Twenty Three Lakh Forty Five Thousand Six Hundred Seventy Eight");
        expect(invoice.amountInWords(101180)).toBe("Rupees One Thousand Eleven and Eighty Paise Only");
        expect(invoice.amountInWords(50000)).toBe("Rupees Five Hundred Only");
    });

    test("splits GST out of a tax-inclusive total: CGST + SGST in the same state", () => {
        const tax = invoice.taxBreakup(118000, 18, "Tamil Nadu", " tamil  nadu ");
        expect(tax.type).toBe("CGST_SGST");
        expect(tax.taxablePaise).toBe(100000);
        expect(tax.cgstPaise + tax.sgstPaise).toBe(18000);
        expect(tax.igstPaise).toBe(0);
    });

    test("uses IGST for another state, and the parts always add up", () => {
        const tax = invoice.taxBreakup(101181, 18, "Tamil Nadu", "Maharashtra");
        expect(tax.type).toBe("IGST");
        expect(tax.taxablePaise + tax.igstPaise).toBe(101181);
    });
});

// ==========================================
// INVOICE DATA
// ==========================================

const ORDER = {
    id: "33333333-3333-4333-8333-333333333333",
    order_number: "JP-20261212-0001",
    user_id: "u1",
    status: "confirmed",
    payment_status: "pending",
    payment_method: "cod",
    currency: "INR",
    subtotal_paise: 99800,
    tax_paise: 0,
    shipping_paise: 4000,
    discount_paise: 0,
    total_paise: 103800,
    placed_at: "2026-12-12T10:00:00Z",
    shipping_address: {
        full_name: "Asha Kumar", phone: "9876543210", address_line1: "12 Main Road",
        address_line2: "", city: "Coimbatore", state: "Tamil Nadu", postal_code: "641032", country: "India"
    },
    order_items: [
        { id: "i1", product_id: "p1", product_name: "Project enclosure", product_sku: "ENC-1", material_name: "PETG", quantity: 2, unit_price_paise: 49900, line_total_paise: 99800 }
    ],
    shipments: []
};

const userClient = (order) => ({
    from: () => chain({ data: order, error: null })
});

describe("invoice data", () => {
    beforeEach(() => {
        mockAdminTables.store_settings = {
            data: [
                { key: "business", value: { businessName: "JP SMART TECH LABS", gstin: "33ABCDE1234F1Z5", gstRate: 18, defaultHsn: "3926", address: "1 Lab Street", city: "Coimbatore", state: "Tamil Nadu", pincode: "641001" } },
                { key: "store_profile", value: { supportEmail: "hello@example.com", supportPhone: "9000000000" } }
            ],
            error: null
        };
        mockAdminTables.products = { data: [{ id: "p1", specifications: {}, weight_grams: 150 }], error: null };
        mockAdminTables.profiles = { data: { full_name: "Asha Kumar", email: "asha@example.com", phone: "9876543210" }, error: null };
    });

    test("customer invoice has seller, buyer, HSN, GST split and words", async () => {
        const data = await invoice.getCustomerInvoice(userClient(ORDER), "u1", ORDER.id);

        expect(data.invoiceNumber).toBe("BILL/JP/26-27/20261212-0001");
        expect(data.seller).toMatchObject({ name: "JP SMART TECH LABS", gstin: "33ABCDE1234F1Z5", pincode: "641001" });
        expect(data.buyer).toMatchObject({ name: "Asha Kumar", pincode: "641032", state: "Tamil Nadu" });
        expect(data.items[0]).toMatchObject({ hsn: "3926", quantity: 2, amountPaise: 99800, weightGrams: 300 });
        expect(data.tax.type).toBe("CGST_SGST");
        expect(data.tax.taxablePaise + data.tax.taxPaise).toBe(103800);
        expect(data.amountInWords).toBe("Rupees One Thousand Thirty Eight Only");
        expect(data.totalWeightGrams).toBe(300);
    });

    test("no GST breakup when the store has no GSTIN", async () => {
        mockAdminTables.store_settings = { data: [{ key: "business", value: { gstRate: 18 } }], error: null };
        const data = await invoice.getCustomerInvoice(userClient(ORDER), "u1", ORDER.id);
        expect(data.tax).toBeNull();
    });

    test.each([
        ["pending", /once the store confirms/],
        ["cancelled", /no bill/]
    ])("customer cannot get an invoice for a %s order", async (status, message) => {
        await expect(invoice.getCustomerInvoice(userClient({ ...ORDER, status }), "u1", ORDER.id))
            .rejects.toMatchObject({ statusCode: 400, message: expect.stringMatching(message) });
    });

    test("shows the customer's organisation", async () => {
        mockAdminTables.profiles.data.organisation = "Asha Works";
        const data = await invoice.getCustomerInvoice(userClient(ORDER), "u1", ORDER.id);
        expect(data.buyer.organisation).toBe("Asha Works");
    });

    test("the payment ID is for online payments that went through", async () => {
        const idFor = async (method, status) => (await invoice.getCustomerInvoice(userClient({
            ...ORDER, payment_method: method,
            payments: [{ razorpay_payment_id: "pay_1", payment_status: status, payment_method: "upi" }]
        }), "u1", ORDER.id)).paymentId;

        expect(await idFor("online", "captured")).toBe("pay_1");
        expect(await idFor("online", "failed")).toBe("");
        expect(await idFor("cod", "captured")).toBe("");
    });

    test("a line without a material shows the product's", async () => {
        const order = { ...ORDER, order_items: [{ ...ORDER.order_items[0], material_name: null }] };
        mockAdminTables.products.data[0].product_materials = [
            { is_active: true, materials: { name: "PLA" } }, { is_active: false, materials: { name: "ABS" } }
        ];
        const data = await invoice.getCustomerInvoice(userClient(order), "u1", ORDER.id);
        expect(data.items[0].material).toBe("PLA");
    });

    test("missing order is a 404", async () => {
        await expect(invoice.getCustomerInvoice(userClient(null), "u1", ORDER.id))
            .rejects.toMatchObject({ statusCode: 404 });
    });

    test("seller gets the label data for a pending order, with the customer's email", async () => {
        const data = await invoice.getSellerInvoice(userClient({ ...ORDER, status: "pending" }), ORDER.id);
        expect(data.buyer.email).toBe("asha@example.com");
        expect(data.paymentMethod).toBe("cod");
    });
});

describe("bill pictures and custom prints", () => {
    const REQUEST = {
        id: "44444444-4444-4444-8444-444444444444", request_number: "CR-261212-7K3QX", user_id: "u1",
        title: "3D print: 2 models", status: "approved", quoted_price_paise: 52000,
        quoted_at: "2026-12-18T10:00:00Z", submitted_at: "2026-12-12T10:00:00Z",
        requirements: {
            quotation: { printCostPaise: 40000, materialCostPaise: 7000, deliveryChargePaise: 5000 },
            picturePath: "u1/44444444-4444-4444-8444-444444444444/model-picture.jpg",
            files: [
                { name: "Top cap.stl", material: "PETG", quantity: 2, weightGrams: 30, supportGrams: 1 },
                { name: "Holder.stl", material: "PETG", quantity: 1, weightGrams: 34, supportGrams: 0.5 }
            ]
        }
    };
    const get = (request, options) => invoice.getCustomerRequestInvoice({
        from: (table) => chain(table === "addresses" ? { data: ORDER.shipping_address, error: null } : { data: request, error: null })
    }, "u1", REQUEST.id, options);

    beforeEach(() => {
        mockAdminTables.profiles = { data: { full_name: "Asha Kumar", email: "asha@example.com" }, error: null };
    });

    test("products show their primary photo", async () => {
        mockAdminTables.products = { data: [{ id: "p1", product_images: [
            { storage_path: "other.jpg", is_primary: false, sort_order: 0 },
            { storage_path: "main.jpg", is_primary: true, sort_order: 1 }
        ] }], error: null };
        const data = await invoice.getCustomerInvoice(userClient(ORDER), "u1", ORDER.id);
        expect(data.items[0].imageUrl).toMatch(/main\.jpg$/);
    });

    test("a custom print uses the quoted price, the slicer's weights and its picture", async () => {
        const data = await get(REQUEST);
        expect(data).toMatchObject({ kind: "custom", invoiceNumber: "BILL/JP/26-27/261212-7K3QX", subtotalPaise: 47000, shippingPaise: 5000, totalPaise: 52000, paymentStatus: null });
        expect(data.items[0]).toMatchObject({ name: "Top cap, Holder", material: "PETG", quantity: 3, weightGrams: 94, supportGrams: 2.5, amountPaise: 47000 });
        expect(data.items[0].imageUrl).toBe(`https://signed.test/${REQUEST.requirements.picturePath}`);
        expect(data.buyer).toMatchObject({ city: "Coimbatore", email: "asha@example.com" });
    });

    test("the quotation is ready before approval, with its own number", async () => {
        const quoted = { ...REQUEST, status: "quoted", requirements: { ...REQUEST.requirements, quotation: { ...REQUEST.requirements.quotation, validUntil: "2026-12-31T18:29:59Z" } } };
        const data = await get(quoted, { quotation: true });
        expect(data).toMatchObject({ quotationNumber: "QUO/JP/26-27/261212-7K3QX", validUntil: "2026-12-31T18:29:59Z", totalPaise: 52000 });
        expect(data.invoiceNumber).toBeUndefined();
        // 5% of 94 g, inside the same total; the bill has no such line
        expect(data.items[0]).toMatchObject({ weightGrams: 94, wastagePercent: 5, wastageGrams: 4.7, amountPaise: 47000 });
        expect((await get(REQUEST)).items[0].wastageGrams).toBeUndefined();

        quoted.requirements.quotation.wastagePercent = 10;
        expect((await get(quoted, { quotation: true })).items[0].wastageGrams).toBe(9.4);

        // A bulk order of a product listed in the shop has no wastage
        quoted.requirements.bulk = { productId: "p1" };
        expect((await get(quoted, { quotation: true })).items[0].wastageGrams).toBeUndefined();

        await expect(get({ ...REQUEST, status: "under_review" }, { quotation: true })).rejects.toMatchObject({ statusCode: 400 });
    });

    test("never links a picture path that is not the request's own", async () => {
        const data = await get({ ...REQUEST, requirements: { ...REQUEST.requirements, picturePath: "u2/secret/model.stl" } });
        expect(data.items[0].imageUrl).toBeNull();
    });

    test.each([["quoted", 400], ["cancelled", 400]])("no bill for a %s request", async (status, statusCode) => {
        await expect(get({ ...REQUEST, status })).rejects.toMatchObject({ statusCode });
    });

    test("another customer's request is a 404", async () => {
        await expect(get(null)).rejects.toMatchObject({ statusCode: 404 });
    });
});

// ==========================================
// HOME PAGE OFFER BANNERS
// ==========================================

describe("offer banners", () => {
    const run = async (body) => {
        const req = { body, params: {}, query: {}, headers: {} };
        let status = 200;
        let payload = null;
        const res = { status: (code) => { status = code; return res; }, json: (value) => { payload = value; return res; } };
        for (const middleware of createBannerValidator) {
            let advanced = false;
            await middleware(req, res, () => { advanced = true; });
            if (!advanced) break;
        }
        return { status, payload, body: req.body };
    };

    test.each([
        ["/shop", 200],
        ["https://example.com/sale", 200],
        ["//evil.example.com", 400],
        ["javascript:alert(1)", 400],
        ["http://insecure.example.com", 400]
    ])("link %s gives %i", async (linkUrl, expected) => {
        const { status } = await run({ linkUrl });
        expect(status).toBe(expected);
    });

    test("turns form text into typed values", async () => {
        const { status, body } = await run({ isActive: "false", sortOrder: "3", title: "  Sale  " });
        expect(status).toBe(200);
        expect(body).toMatchObject({ isActive: false, sortOrder: 3, title: "Sale" });
        expect(toRow(body)).toMatchObject({ is_active: false, sort_order: 3, title: "Sale" });
    });

    test("end date must be after the start date", async () => {
        const { status } = await run({ startsAt: "2026-12-20T00:00:00Z", endsAt: "2026-12-10T00:00:00Z" });
        expect(status).toBe(400);
    });

    test("empty fields clear the column", () => {
        expect(toRow({ couponId: "", linkUrl: "" })).toEqual({ coupon_id: null, link_url: null });
    });

    test("public list maps image URLs and coupons", async () => {
        mockRpc.mockResolvedValue({
            data: [{
                id: "b1", title: "Festive sale", subtitle: null, image_path: "banners/a.webp", link_url: "/shop", button_label: null,
                coupon_code: "FEST20", coupon_description: "20% off", coupon_discount_type: "percentage",
                coupon_discount_value: "2000", coupon_min_order_paise: "50000", coupon_expires_at: null
            }],
            error: null
        });

        const [banner] = await listPublicBanners(require("../src/database/supabase").supabaseAdmin);
        expect(banner.imageUrl).toBe("https://cdn.test/promo-banners/banners/a.webp");
        expect(banner.coupon).toMatchObject({ code: "FEST20", discountValue: 2000, minOrderPaise: 50000 });
    });

    test("public list is empty (not an error) before migration 036", async () => {
        mockRpc.mockResolvedValue({ data: null, error: { code: "PGRST202" } });
        await expect(listPublicBanners(require("../src/database/supabase").supabaseAdmin)).resolves.toEqual([]);
    });
});

// ==========================================
// BULK ORDERS START AT 20
// ==========================================

describe("bulk order minimum", () => {
    const validate = async (quantity) => {
        const req = {
            body: { service: "bulk-order", title: "Bulk enclosures", description: "Need enclosures for a batch of devices", quantity, phone: "9876543210" },
            params: {}, query: {}, headers: {}
        };
        let status = 200;
        const res = { status: (code) => { status = code; return res; }, json: () => res };
        for (const middleware of [...createServiceRequestValidator, require("../src/middleware/validateRequest")]) {
            let advanced = false;
            await middleware(req, res, () => { advanced = true; });
            if (!advanced) break;
        }
        return status;
    };

    test("19 pieces is refused, 20 is accepted", async () => {
        expect(await validate("19")).toBe(400);
        expect(await validate("20")).toBe(200);
    });
});
