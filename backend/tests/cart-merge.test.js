// Guest cart merge after sign-in: one line per product and material, the
// larger quantity wins (nothing counted twice), unavailable products are
// skipped, and the input rules refuse bad data.

const express = require("express");
const request = require("supertest");

jest.mock("../src/modules/products/product-image.service", () => ({
    withImageUrls: (images) => images || []
}));

const cartService = require("../src/modules/cart/cart.service");
const { mergeCartValidator } = require("../src/modules/cart/cart.validators");

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const GONE = "33333333-3333-4333-8333-333333333333";

// A tiny in-memory stand-in for the tables the merge touches.
const fakeDb = ({ cartItems = [] } = {}) => {
    const state = { cartItems: cartItems.map((item) => ({ ...item })), inserts: [], updates: [] };

    const from = (table) => {
        const filters = {};
        let mode = "select";
        let payload = null;

        const run = () => {
            if (table === "carts") return { data: { id: "cart-1", user_id: "user-1", status: "active" }, error: null };

            if (table === "products") {
                const id = filters.id;
                return {
                    data: id === GONE ? null : { id, base_price_paise: 10000, sale_price_paise: null, status: "active" },
                    error: null
                };
            }

            if (table === "cart_items") {
                if (mode === "insert") {
                    state.inserts.push(payload);
                    state.cartItems.push({ id: `new-${state.inserts.length}`, ...payload });
                    return { data: null, error: null };
                }
                if (mode === "update") {
                    state.updates.push({ id: filters.id, ...payload });
                    const row = state.cartItems.find((item) => item.id === filters.id);
                    Object.assign(row, payload);
                    return { data: null, error: null };
                }
                if (filters.product_id) {
                    const row = state.cartItems.find(
                        (item) =>
                            item.product_id === filters.product_id &&
                            (item.material_id || null) === (filters.material_id ?? null)
                    );
                    return { data: row || null, error: null };
                }
                return { data: state.cartItems.map((item) => ({ ...item, products: null })), error: null };
            }

            return { data: null, error: null };
        };

        const builder = {
            select: () => builder,
            insert: (value) => { mode = "insert"; payload = value; return builder; },
            update: (value) => { mode = "update"; payload = value; return builder; },
            eq: (column, value) => { filters[column] = value; return builder; },
            is: (column, value) => { filters[column] = value; return builder; },
            order: () => builder,
            single: () => Promise.resolve(run()),
            maybeSingle: () => Promise.resolve(run()),
            then: (resolve, reject) => Promise.resolve(run()).then(resolve, reject)
        };
        return builder;
    };

    return { from, state };
};

describe("mergeItems", () => {
    test("adds guest lines that are not in the account cart", async () => {
        const db = fakeDb();
        const result = await cartService.mergeItems(db, "user-1", [{ productId: A, quantity: 2 }]);

        expect(db.state.inserts).toHaveLength(1);
        expect(db.state.inserts[0]).toMatchObject({ product_id: A, quantity: 2, price_at_addition_paise: 10000 });
        expect(result.merge).toEqual({ merged: 1, skipped: 0 });
    });

    test("an item already in the account cart keeps the larger quantity, never the sum", async () => {
        const db = fakeDb({ cartItems: [{ id: "line-a", cart_id: "cart-1", product_id: A, material_id: null, quantity: 3 }] });

        await cartService.mergeItems(db, "user-1", [{ productId: A, quantity: 2 }]);
        expect(db.state.updates).toHaveLength(0);
        expect(db.state.inserts).toHaveLength(0);

        await cartService.mergeItems(db, "user-1", [{ productId: A, quantity: 5 }]);
        expect(db.state.updates).toEqual([expect.objectContaining({ id: "line-a", quantity: 5 })]);
    });

    test("the same product twice in the guest cart becomes one line", async () => {
        const db = fakeDb();
        await cartService.mergeItems(db, "user-1", [
            { productId: B, quantity: 2 },
            { productId: B, quantity: 3 }
        ]);
        expect(db.state.inserts).toHaveLength(1);
        expect(db.state.inserts[0].quantity).toBe(5);
    });

    test("a product that can no longer be bought is skipped, the rest merge", async () => {
        const db = fakeDb();
        const result = await cartService.mergeItems(db, "user-1", [
            { productId: GONE, quantity: 1 },
            { productId: A, quantity: 1 }
        ]);
        expect(result.merge).toEqual({ merged: 1, skipped: 1 });
        expect(db.state.inserts.map((row) => row.product_id)).toEqual([A]);
    });

    test("more than 50 lines is refused", async () => {
        const items = Array.from({ length: 51 }, () => ({ productId: A, quantity: 1 }));
        await expect(cartService.mergeItems(fakeDb(), "user-1", items)).rejects.toMatchObject({ statusCode: 400 });
    });
});

describe("merge input rules", () => {
    const app = express();
    app.use(express.json());
    app.post("/merge", mergeCartValidator, (req, res) => res.json({ ok: true }));

    test("accepts a valid guest cart", async () => {
        const res = await request(app).post("/merge").send({ items: [{ productId: A, materialId: null, quantity: 2 }] });
        expect(res.status).toBe(200);
    });

    test.each([
        ["no items", { items: [] }],
        ["a bad product id", { items: [{ productId: "x", quantity: 1 }] }],
        ["a quantity of 100", { items: [{ productId: A, quantity: 100 }] }],
        ["a list customization", { items: [{ productId: A, quantity: 1, customization: [] }] }]
    ])("refuses %s", async (_label, body) => {
        const res = await request(app).post("/merge").send(body);
        expect(res.status).toBe(400);
    });
});
