// Quotation: filled in from the request, sent by the seller, accepted by the
// customer, and then a cart line and an order like any other.

const mockAdmin = { results: {}, signed: [] };

jest.mock("../src/database/supabase", () => {
    const { createFakeSupabase } = require("./seller/fakeSupabase");
    return {
        supabaseAdmin: {
            from: (table) => createFakeSupabase(mockAdmin.results).from(table),
            storage: {
                from: () => ({
                    createSignedUrl: async (path) => ({ data: { signedUrl: `https://files/${path}` } }),
                    createSignedUrls: async (paths) => {
                        mockAdmin.signed.push(...paths);
                        return { data: paths.map((path) => ({ path, signedUrl: `https://files/${path}` })) };
                    },
                    upload: async () => ({ error: null })
                })
            }
        },
        createUserClient: () => ({})
    };
});
jest.mock("../src/services/orderEmails", () => ({
    notifyQuotationSent: jest.fn(),
    notifyStoreOfQuotationChanges: jest.fn(),
    notifyStoreOfCustomRequest: jest.fn()
}));

const { createFakeSupabase } = require("./seller/fakeSupabase");
const { readQuotation, publicLines } = require("../src/services/quotation.lines");
const quotations = require("../src/modules/seller/seller.quotation.service");
const engagement = require("../src/modules/seller/seller.engagement.service");
const requests = require("../src/modules/services/serviceRequest.service");
const cart = require("../src/modules/cart/cart.service");
const { buildInvoice, buildRequestDocument } = require("../src/services/invoice.service");
const { notifyQuotationSent, notifyStoreOfQuotationChanges } = require("../src/services/orderEmails");

const USER = "11111111-1111-4111-8111-111111111111";
const ID = "22222222-2222-4222-8222-222222222222";
const PRODUCT = "33333333-3333-4333-8333-333333333333";
const PICTURE = `${USER}/${ID}/quotation/a.jpg`;

const request = (requirements = {}, extra = {}) => ({
    id: ID, request_number: "CR-270101-AAAAA", user_id: USER, title: "3D print: gear.stl", status: "submitted",
    quoted_price_paise: null, submitted_at: "2027-01-01T05:00:00Z", requirements, ...extra
});
const LINE = { name: "Gear", material: "PLA", quantity: 10, unitPaise: 500, weightGrams: 20, imagePath: PICTURE };

beforeEach(() => {
    jest.clearAllMocks();
    mockAdmin.results = {};
    mockAdmin.signed = [];
});

describe("reading the seller's quotation", () => {
    const read = (input) => readQuotation({ lines: [LINE], deliveryChargePaise: 6900, ...input }, request(), 5);

    test("adds up the lines and the delivery", () => {
        const { quotation, totalPaise } = read({ message: " Hi ", terms: ["One", " "] });
        expect(totalPaise).toBe(11900);
        expect(quotation).toMatchObject({ lines: [LINE], deliveryChargePaise: 6900, wastagePercent: 5, message: "Hi", terms: ["One"] });
    });

    test("drops pictures that are not this request's", () => {
        for (const imagePath of ["someone/else.jpg", `${USER}/${ID}/quotation/../../x.jpg`, `${USER}/${ID}/1/file.stl`]) {
            expect(read({ lines: [{ ...LINE, imagePath }] }).quotation.lines[0].imagePath).toBeUndefined();
        }
    });

    test.each([
        [{ lines: [] }], [{ lines: [{ ...LINE, name: " " }] }], [{ lines: [{ ...LINE, quantity: 1.5 }] }],
        [{ lines: [{ ...LINE, unitPaise: -1 }] }], [{ lines: [{ ...LINE, unitPaise: 0 }] }],
        [{ deliveryChargePaise: -5 }], [{ validUntil: "2020-01-01" }]
    ])("refuses %j", (input) => {
        expect(() => read(input)).toThrow(expect.objectContaining({ statusCode: 400 }));
    });
});

describe("the quotation filled in for the seller", () => {
    test("customise page: every model with its weight and price, and the picture once", () => {
        const path = `${USER}/${ID}/model-picture.jpg`;
        const lines = quotations.draftLines(request({
            picturePath: path,
            files: [
                { name: "gear.stl", quantity: 4, material: "PETG", weightGrams: 2.5, pricePaise: 4200 },
                { name: "box.3mf", quantity: 1, weightGrams: 7, pricePaise: 3000 },
                { name: "photo.jpg" }
            ],
            material: "PLA"
        }));
        expect(lines).toEqual([
            { name: "gear", quantity: 4, unitPaise: 1050, material: "PETG", weightGrams: 10, imagePath: path },
            { name: "box", quantity: 1, unitPaise: 3000, material: "PLA", weightGrams: 7, imagePath: null }
        ]);
    });

    test("bulk order: the products at the bulk price the customer saw", () => {
        const lines = quotations.draftLines(
            request({ bulk: { items: [{ productId: PRODUCT, name: "Lamp", quantity: 50, totalPaise: 450000 }] } }),
            { [PRODUCT]: { weight_grams: 30 } }
        );
        expect(lines[0]).toMatchObject({ name: "Lamp", quantity: 50, unitPaise: 9000, weightGrams: 1500, productId: PRODUCT });
    });

    test("quotation page: the title and quantity, the price still to be written", async () => {
        const draft = await quotations.getDraft(
            createFakeSupabase({ service_requests: { data: request({ quantity: 3 }, { title: "Drone frame" }) } }), ID
        );
        expect(draft).toMatchObject({
            quotationNumber: "QUO/JP/26-27/270101-AAAAA",
            lines: [{ name: "Drone frame", quantity: 3, unitPaise: 0 }],
            deliveryChargePaise: 6900
        });
    });
});

describe("sending", () => {
    const input = { lines: [LINE], deliveryChargePaise: 0 };

    test("saves the price and tells the customer", async () => {
        const supabase = createFakeSupabase({ service_requests: [{ data: request({ notes: "x" }) }, { data: [request()] }] });
        await engagement.updateCustomRequest(supabase, "seller", ID, { status: "quoted", quotation: input });
        const [, row] = supabase.calls[1].steps.find(([name]) => name === "update");
        expect(row).toMatchObject({ status: "quoted", quoted_price_paise: 5000, requirements: { notes: "x", quotation: { lines: [LINE] } } });
        expect(notifyQuotationSent).toHaveBeenCalledTimes(1);
    });

    test("is not possible once the customer has agreed", async () => {
        const supabase = createFakeSupabase({ service_requests: { data: request({}, { status: "approved" }) } });
        await expect(quotations.send(supabase, "seller", ID, input)).rejects.toMatchObject({ statusCode: 400 });
    });

    test("a request can't be marked quoted without a quotation, or moved away from its order", async () => {
        const load = (status) => createFakeSupabase({
            service_requests: { data: request({}, { status }) },
            order_items: { data: [{ service_request_id: ID, orders: { id: "o", order_number: "JP1", status: "confirmed", payment_method: "cod", payment_status: "pending" } }] }
        });
        await expect(engagement.updateCustomRequest(load("under_review"), "s", ID, { status: "quoted" })).rejects.toMatchObject({ statusCode: 400 });
        await expect(engagement.updateCustomRequest(load("approved"), "s", ID, { status: "cancelled" })).rejects.toThrow("JP1");
    });
});

describe("documents", () => {
    const quoted = (lines) => request({ quotation: { lines, deliveryChargePaise: 1000, wastagePercent: 5, terms: ["Mine"] } },
        { status: "quoted", quoted_at: "2027-01-01T05:00:00Z", quoted_price_paise: 6000 });

    test("a custom print quotation has a row per item, its picture, and the wastage", async () => {
        const { document } = await buildRequestDocument(quoted([LINE]));
        expect(document).toMatchObject({
            rateBy: "gram", subtotalPaise: 5000, shippingPaise: 1000, totalPaise: 6000, terms: ["Mine"],
            items: [{ name: "Gear", quantity: 10, amountPaise: 5000, weightGrams: 20, wastageGrams: 1, imageUrl: `https://files/${PICTURE}` }]
        });
    });

    test("shop products are priced by the piece, without wastage", async () => {
        const { document } = await buildRequestDocument(quoted([{ ...LINE, productId: PRODUCT }]));
        expect(document.rateBy).toBe("piece");
        expect(document.items[0].wastageGrams).toBeUndefined();
    });

    test("the order's bill shows the quotation's weight and picture, never wastage", () => {
        const bill = buildInvoice({
            id: "o", order_number: "JP270101-1", user_id: USER, placed_at: "2027-01-01T05:00:00Z", total_paise: 6000,
            order_items: [{ product_id: null, product_name: "Gear", material_name: "PLA", quantity: 10, unit_price_paise: 500, line_total_paise: 5000,
                customization: { quotation: { requestId: ID, weightGrams: 20, imagePath: PICTURE } } }]
        }, { gstin: "", gstRate: 0 }, {}, {}, "BILL/1", { [PICTURE]: "https://pic" });
        expect(bill.items[0]).toMatchObject({ weightGrams: 20, imageUrl: "https://pic", material: "PLA" });
        expect(bill.items[0].wastageGrams).toBeUndefined();
    });
});

describe("the customer's side", () => {
    const quotedRequest = request({ quotation: { lines: [LINE], deliveryChargePaise: 6900, validUntil: "2099-01-01" } },
        { status: "quoted", quoted_price_paise: 11900 });

    test("My Requests shows the lines, and whether it is in the cart or ordered", async () => {
        const [mine] = await requests.listMyServiceRequests(createFakeSupabase({
            service_requests: { data: [quotedRequest] },
            cart_items: { data: [{ service_request_id: ID }] },
            order_items: { data: [{ service_request_id: ID, orders: { id: "o", order_number: "JP1", status: "pending", payment_method: "online", payment_status: "pending" } }] }
        }), USER);
        expect(mine).toMatchObject({ in_cart: true, order: null });
        expect(mine.quotation_lines[0]).toMatchObject({ name: "Gear", line_total_paise: 5000, image_url: `https://files/${PICTURE}` });
    });

    test("accepting and asking for changes go through the database", async () => {
        const rpc = jest.fn(async () => ({ data: { id: ID, title: "Gear", request_number: "CR" }, error: null }));
        await requests.respondToQuotation({ rpc }, ID, { accept: true });
        expect(rpc).toHaveBeenLastCalledWith("respond_to_quotation", { p_request_id: ID, p_accept: true, p_message: null });
        expect(notifyStoreOfQuotationChanges).not.toHaveBeenCalled();
        await requests.respondToQuotation({ rpc }, ID, { accept: false, message: "Blue please" });
        expect(notifyStoreOfQuotationChanges).toHaveBeenCalledTimes(1);

        rpc.mockResolvedValue({ data: null, error: { code: "P0001", message: "This quotation has expired. Ask us for a new one." } });
        await expect(requests.respondToQuotation({ rpc }, ID, { accept: true })).rejects.toMatchObject({ statusCode: 400 });
    });

    const cartWith = (service_requests) => createFakeSupabase({
        carts: { data: { id: "c", cart_items: [{ id: "i", product_id: null, service_request_id: ID, quantity: 1, customization: {}, service_requests }] } },
        cart_items: { data: { product_id: null, service_request_id: ID, quantity: 1 } }
    });

    test("the cart line has the seller's price and a fixed quantity", async () => {
        const data = await cart.getCart(cartWith(quotedRequest), USER);
        expect(data.items[0]).toMatchObject({ is_available: true, line_total_paise: 5000, quotation: { delivery_paise: 6900, title: "3D print: gear.stl" } });
        expect(data.summary.subtotal_paise).toBe(5000);
        expect(JSON.stringify(data.items[0])).not.toContain("requirements");
        await expect(cart.updateItemQuantity(cartWith(quotedRequest), USER, "i", 2)).rejects.toMatchObject({ statusCode: 400 });
    });

    test("an expired quotation can't be bought", async () => {
        const expired = { ...quotedRequest, requirements: { quotation: { lines: [LINE], validUntil: "2020-01-01" } } };
        expect((await cart.getCart(cartWith(expired), USER)).items[0].is_available).toBe(false);
    });

    test("quotations from before they had lines are one line", () => {
        expect(publicLines(request({ quotation: { deliveryChargePaise: 1000 } }, { quoted_price_paise: 6000 })))
            .toMatchObject([{ quantity: 1, line_total_paise: 5000 }]);
    });
});
