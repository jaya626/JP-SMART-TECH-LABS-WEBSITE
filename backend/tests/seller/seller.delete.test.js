// Sellers can delete an empty category or an unused coupon, never one that
// products or orders depend on.
beforeAll(() => jest.spyOn(console, "error").mockImplementation(() => {}));
afterAll(() => console.error.mockRestore());

const { createFakeSupabase } = require("./fakeSupabase");

const mockAdmin = { from: jest.fn() };
jest.mock("../../src/database/supabase", () => ({ supabaseAdmin: mockAdmin }));
const mockDeleteImage = jest.fn(async () => {});
jest.mock("../../src/modules/products/product-image.service", () => ({
    withImageUrls: (value) => value,
    uploadProductImage: jest.fn(),
    deleteProductImage: (...args) => mockDeleteImage(...args)
}));

const { deleteCategory } = require("../../src/modules/seller/seller.catalog.service");
const { deleteCoupon } = require("../../src/modules/seller/seller.engagement.service");

const ok = (data) => ({ data, error: null });
const linked = { data: null, error: { code: "23503", message: "foreign key" } };
const deletes = (client) => client.calls.filter((call) => call.steps.some(([name]) => name === "delete"));
const withProducts = (products) => {
    mockAdmin.from = createFakeSupabase({ products: ok(products) }).from;
};

beforeEach(() => {
    mockDeleteImage.mockClear();
    withProducts([]);
});

describe("deleteCategory", () => {
    const image = "https://x.supabase.co/storage/v1/object/public/product-images/categories/c1/a.webp";

    test("deletes an empty category and its image", async () => {
        const client = createFakeSupabase({ categories: [ok({ id: "c1", image_url: image }), ok([{ id: "c1" }])] });
        await expect(deleteCategory(client, "c1")).resolves.toEqual({ id: "c1", deleted: true });
        expect(deletes(client)).toHaveLength(1);
        expect(deletes(client)[0].steps).toContainEqual(["eq", "id", "c1"]);
        expect(mockDeleteImage).toHaveBeenCalledWith("categories/c1/a.webp");
    });

    test("refuses while it has products, counting archived ones", async () => {
        withProducts([{ status: "active" }, { status: "archived" }]);
        const client = createFakeSupabase({ categories: ok({ id: "c1", image_url: image }) });
        await expect(deleteCategory(client, "c1")).rejects.toMatchObject({
            statusCode: 409,
            message: expect.stringContaining("2 products (1 archived)")
        });
        expect(deletes(client)).toHaveLength(0);
        expect(mockDeleteImage).not.toHaveBeenCalled();
    });

    test("refuses when a product was added at the same moment", async () => {
        const client = createFakeSupabase({ categories: [ok({ id: "c1", image_url: image }), linked] });
        await expect(deleteCategory(client, "c1")).rejects.toMatchObject({ statusCode: 409 });
        expect(mockDeleteImage).not.toHaveBeenCalled();
    });

    test("reports a missing category and a missing database update", async () => {
        await expect(deleteCategory(createFakeSupabase({ categories: ok(null) }), "c1")).rejects.toMatchObject({ statusCode: 404 });
        const blocked = createFakeSupabase({ categories: [ok({ id: "c1", image_url: image }), ok([])] });
        await expect(deleteCategory(blocked, "c1")).rejects.toMatchObject({ statusCode: 503 });
        expect(mockDeleteImage).not.toHaveBeenCalled();
    });
});

describe("deleteCoupon", () => {
    test("deletes an unused coupon", async () => {
        const client = createFakeSupabase({ coupons: [ok({ id: "k1", usage_count: 0 }), ok([{ id: "k1" }])] });
        await expect(deleteCoupon(client, "k1")).resolves.toEqual({ id: "k1", deleted: true });
        expect(deletes(client)).toHaveLength(1);
    });

    test("refuses a used coupon", async () => {
        const client = createFakeSupabase({ coupons: ok({ id: "k1", usage_count: 1 }) });
        await expect(deleteCoupon(client, "k1")).rejects.toMatchObject({ statusCode: 409 });
        expect(deletes(client)).toHaveLength(0);
    });

    test("refuses when an order used it at the same moment", async () => {
        const client = createFakeSupabase({ coupons: [ok({ id: "k1", usage_count: 0 }), linked] });
        await expect(deleteCoupon(client, "k1")).rejects.toMatchObject({ statusCode: 409 });
    });

    test("reports a missing coupon and a missing database update", async () => {
        await expect(deleteCoupon(createFakeSupabase({ coupons: ok(null) }), "k1")).rejects.toMatchObject({ statusCode: 404 });
        const blocked = createFakeSupabase({ coupons: [ok({ id: "k1", usage_count: 0 }), ok([])] });
        await expect(deleteCoupon(blocked, "k1")).rejects.toMatchObject({ statusCode: 503 });
    });
});
