// Personalised products: the seller's list of details, the mandatory check
// when adding to the cart, private files and the seller's links.

const express = require("express");
const request = require("supertest");

const mockBucket = {
    upload: jest.fn(async () => ({ error: null })),
    remove: jest.fn(async () => ({ error: null })),
    createSignedUrls: jest.fn(async (paths) => ({
        data: paths.map((path) => ({ path, signedUrl: `https://files.test/${path}` })),
        error: null
    })),
    createSignedUrl: jest.fn(async (path) => ({ data: { signedUrl: `https://files.test/${path}?download` }, error: null }))
};

jest.mock("../src/database/supabase", () => ({
    // Stock is not tracked in these tests.
    supabaseAdmin: {
        storage: { from: () => mockBucket },
        from: () => require("./seller/fakeSupabase").createFakeSupabase().from("inventory")
    },
    createSupabaseUserClient: jest.fn()
}));
jest.mock("../src/modules/products/product-image.service", () => ({ withImageUrls: (images) => images || [] }));
jest.mock("../src/services/orderEmails", () => ({ notifyOrderStatus: jest.fn(), notifyRefund: jest.fn() }));

let mockDb;
jest.mock("../src/middleware/authenticate", () => (req, res, next) => {
    req.user = { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" };
    req.supabase = mockDb;
    next();
});
jest.mock("../src/middleware/authorize", () => () => (req, res, next) => next());

const { createFakeSupabase } = require("./seller/fakeSupabase");
const { cleanFields, isComplete, selectWithCustomization } = require("../src/modules/products/product-customization");
const cartService = require("../src/modules/cart/cart.service");
const cartRoutes = require("../src/modules/cart/cart.routes");
const errorHandler = require("../src/middleware/errorHandler");
const sales = require("../src/modules/seller/seller.sales.service");
const { createProductValidator } = require("../src/modules/products/product.validators");

const USER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const OTHER = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const PRODUCT = "11111111-1111-4111-8111-111111111111";
const FILE = "22222222-2222-4222-8222-222222222222.jpg";
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]);

const PHOTO = { id: "f-photo", type: "image", label: "Photo for the frame", help: "" };
const NAME = { id: "f-name", type: "text", label: "Name", help: "", maxLength: 10 };

const product = (fields, extra = {}) => ({
    data: { id: PRODUCT, base_price_paise: 50000, sale_price_paise: null, is_customizable: true, customization_fields: fields, status: "active", ...extra },
    error: null
});
const cartRow = { data: { id: "cart-1" }, error: null };
const db = (fields, extra) =>
    createFakeSupabase({
        carts: cartRow,
        products: product(fields, extra),
        cart_items: { data: { id: "line-1" }, error: null }
    });

const insertedRow = (fake) =>
    fake.calls.filter((call) => call.table === "cart_items").flatMap((call) => call.steps).find(([name]) => name === "insert")?.[1];

const app = express();
app.use(express.json());
app.use("/cart", cartRoutes);
app.use(errorHandler);

beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => console.error.mockRestore());

describe("the seller's list", () => {
    test("is trimmed, and unknown keys are dropped", () => {
        expect(cleanFields([{ ...NAME, label: "  Name ", extra: 1 }])).toEqual([NAME]);
        expect(cleanFields([{ id: "a", type: "text", label: "Name" }])[0].maxLength).toBe(100);
    });

    test.each([
        ["an unknown type", [{ ...PHOTO, type: "audio" }]],
        ["no label", [{ ...PHOTO, label: " " }]],
        ["the same id twice", [PHOTO, PHOTO]],
        ["a text limit over 500", [{ ...NAME, maxLength: 501 }]],
        ["two videos", [{ ...PHOTO, type: "video" }, { ...PHOTO, id: "b", type: "video" }]],
        ["six details", [1, 2, 3, 4, 5, 6].map((id) => ({ ...PHOTO, id: `f${id}` }))],
        ["not a list", {}]
    ])("refuses %s", (_label, fields) => {
        expect(() => cleanFields(fields)).toThrow();
    });

    test("the product form cannot switch customisation on without a detail", async () => {
        const form = express();
        form.use(express.json());
        form.post("/", createProductValidator, (req, res) => res.json(req.body));
        const base = { name: "Photo frame", categoryId: PRODUCT, basePricePaise: 50000, isCustomizable: true };

        expect((await request(form).post("/").send({ ...base, customizationFields: [] })).status).toBe(400);
        const ok = await request(form).post("/").send({ ...base, customizationFields: [PHOTO] });
        expect(ok.status).toBe(200);
        expect(ok.body.customizationFields).toEqual([PHOTO]);
    });

    test("reads fall back while the new column does not exist", async () => {
        const run = jest.fn()
            .mockResolvedValueOnce({ error: { code: "42703", message: "column products.customization_fields does not exist" } })
            .mockResolvedValueOnce({ data: [], error: null });
        expect(await selectWithCustomization(run, "id, customization_fields, status")).toEqual({ data: [], error: null });
        expect(run).toHaveBeenLastCalledWith("id, status");
    });

    test("an answer of another type does not count", () => {
        expect(isComplete({ items: [{ field_id: "f-photo", type: "text", value: "x" }] }, [PHOTO])).toBe(false);
        expect(isComplete({}, [])).toBe(true);
    });
});

describe("POST /cart/items/custom", () => {
    const send = () => request(app).post("/cart/items/custom").field("productId", PRODUCT).field("quantity", "2");

    test("stores the photo privately and keeps the details on the cart line", async () => {
        mockDb = db([PHOTO, NAME]);
        const res = await send()
            .field("texts", JSON.stringify({ "f-name": " Asha " }))
            .attach("f-photo", JPEG, "me.jpg");

        expect(res.status).toBe(201);
        const row = insertedRow(mockDb);
        expect(row).toMatchObject({ product_id: PRODUCT, material_id: null, quantity: 2, price_at_addition_paise: 50000 });
        expect(row.customization.items[0]).toMatchObject({ field_id: "f-photo", type: "image", name: "me.jpg", size: JPEG.length });
        expect(row.customization.items[0].path).toMatch(new RegExp(`^${USER}/[0-9a-f-]{36}\\.jpg$`));
        expect(row.customization.items[1]).toEqual({ field_id: "f-name", type: "text", label: "Name", value: "Asha" });
    });

    test.each([
        ["the photo is missing", (r) => r.field("texts", '{"f-name":"Asha"}'), /Upload "Photo for the frame"/],
        ["the text is blank", (r) => r.field("texts", '{"f-name":"  "}').attach("f-photo", JPEG, "me.jpg"), /Fill in "Name"/],
        ["the text is too long", (r) => r.field("texts", '{"f-name":"12345678901"}').attach("f-photo", JPEG, "me.jpg"), /up to 10/],
        ["the file is not really a photo", (r) => r.attach("f-photo", Buffer.from("<script>"), "me.jpg"), /not a valid JPG/],
        ["the file type is not allowed", (r) => r.attach("f-photo", Buffer.from("x"), "me.svg"), /JPG, PNG or WebP/],
        ["a video is sent as the photo", (r) => r.field("texts", '{"f-name":"A"}').attach("f-photo", Buffer.from("\0\0\0\0ftypmp42"), "me.mp4"), /must be a JPG/]
    ])("is refused, with nothing stored, when %s", async (_label, build, message) => {
        mockDb = db([PHOTO, NAME]);
        const res = await build(send());

        expect(res.status).toBe(400);
        expect(res.body.message).toMatch(message);
        expect(mockBucket.upload).not.toHaveBeenCalled();
        expect(insertedRow(mockDb)).toBeUndefined();
    });

    test("removes the stored files when the cart line cannot be saved", async () => {
        mockDb = createFakeSupabase({
            carts: cartRow,
            products: product([PHOTO]),
            cart_items: { data: null, error: { code: "XX000" } }
        });
        expect((await send().attach("f-photo", JPEG, "me.jpg")).status).toBe(500);
        expect(mockBucket.remove).toHaveBeenCalledWith([mockBucket.upload.mock.calls[0][0]]);
    });
});

describe("the other ways into the cart", () => {
    test("the normal add button refuses a personalised product", async () => {
        mockDb = db([PHOTO]);
        const res = await request(app).post("/cart/items").send({ productId: PRODUCT, customization: { items: [{ field_id: "f-photo", type: "image", path: "x" }] } });
        expect(res.status).toBe(400);
        expect(insertedRow(mockDb)).toBeUndefined();
    });

    test("customisation switched off: a normal product, and sent customization is ignored", async () => {
        mockDb = createFakeSupabase({
            carts: cartRow,
            products: product([PHOTO], { is_customizable: false }),
            cart_items: [{ data: null, error: null }, { data: { id: "line-1" }, error: null }]
        });
        const res = await request(app).post("/cart/items").send({ productId: PRODUCT, customization: { items: [{ path: `${OTHER}/${FILE}` }] } });
        expect(res.status).toBe(201);
        expect(insertedRow(mockDb)).not.toHaveProperty("customization");
    });

    test("a guest cart merge skips personalised products", async () => {
        const fake = createFakeSupabase({ carts: cartRow, products: product([PHOTO]), cart_items: { data: [], error: null } });
        const result = await cartService.mergeItems(fake, USER, [{ productId: PRODUCT, quantity: 1 }]);
        expect(result.merge).toEqual({ merged: 0, skipped: 1 });
    });
});

describe("cart lines", () => {
    const line = (items) => ({ id: "line-1", product_id: PRODUCT, quantity: 1, price_at_addition_paise: 50000, customization: { items }, products: product([PHOTO]).data });
    const photo = (path) => ({ field_id: "f-photo", type: "image", label: "Photo", path, name: "me.jpg" });

    const cartWith = (items) => ({ data: { ...cartRow.data, cart_items: items }, error: null });

    test("show the customer's own photo, never a path in someone else's folder", async () => {
        const fake = createFakeSupabase({
            carts: cartWith([line([photo(`${USER}/${FILE}`)]), line([photo(`${OTHER}/${FILE}`)]), line([photo(`${USER}/../${OTHER}/${FILE}`)])])
        });
        const { items } = await cartService.getCart(fake, USER);
        expect(items.map((item) => item.customization.items[0].preview_url)).toEqual([`https://files.test/${USER}/${FILE}`, null, null]);
    });

    test("a line without the details cannot be checked out", async () => {
        const fake = createFakeSupabase({ carts: cartWith([line([])]) });
        const cart = await cartService.getCart(fake, USER);
        expect(cart.items[0]).toMatchObject({ needs_customization: true, is_available: false });
        expect(cart.summary).toMatchObject({ has_unavailable_items: true, subtotal_paise: 0 });
    });

    test.each([
        ["deletes the photo", [], 1],
        ["keeps a photo an order uses", [{ id: "order-line" }], 0]
    ])("removing a line %s", async (_label, orderLines, removals) => {
        const fake = createFakeSupabase({
            carts: cartRow,
            cart_items: { data: { id: "line-1", customization: { items: [photo(`${USER}/${FILE}`)] } }, error: null },
            order_items: { data: orderLines, error: null }
        });
        await cartService.removeItem(fake, USER, "line-1");
        expect(mockBucket.remove).toHaveBeenCalledTimes(removals);
    });
});

test("the seller gets links for the order's customer's files only", async () => {
    const item = (field, path) => ({ field_id: field, type: "image", path, name: `${field}.jpg` });
    const fake = createFakeSupabase({
        orders: {
            data: { id: "o1", user_id: USER, order_items: [{ id: "oi1", customization: { items: [item("a", `${USER}/${FILE}`), item("b", `${OTHER}/${FILE}`)] } }, { id: "oi2", customization: {} }] },
            error: null
        }
    });
    expect(await sales.getOrderCustomizationFiles(fake, "o1")).toEqual([
        { order_item_id: "oi1", field_id: "a", url: `https://files.test/${USER}/${FILE}`, download_url: `https://files.test/${USER}/${FILE}?download` }
    ]);
});
