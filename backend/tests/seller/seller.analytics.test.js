// Expected database errors are logged by fail(); keep test output quiet.
beforeAll(() => jest.spyOn(console, "error").mockImplementation(() => {}));
afterAll(() => console.error.mockRestore());

const { createFakeSupabase } = require("./fakeSupabase");

// supabaseAdmin is used for the product catalogue; each test sets its results.
const mockAdmin = { client: null };

jest.mock("../../src/database/supabase", () => ({
    supabaseAdmin: {
        from: (...args) => mockAdmin.client.from(...args)
    }
}));

const { getAnalytics, buildBuckets } = require("../../src/modules/seller/seller.sales.service");

const pad = (value) => String(value).padStart(2, "0");
const today = () => {
    const now = new Date();
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

const order = (overrides) => ({
    id: overrides.id,
    order_number: `JP-${overrides.id}`,
    status: "delivered",
    payment_status: "paid",
    subtotal_paise: 0,
    discount_paise: 0,
    shipping_paise: 0,
    tax_paise: 0,
    total_paise: 0,
    placed_at: new Date().toISOString(),
    order_items: [],
    ...overrides
});

const ORDERS = [
    order({
        id: "a",
        subtotal_paise: 100000,
        discount_paise: 10000,
        shipping_paise: 5000,
        tax_paise: 18000,
        total_paise: 113000,
        order_items: [{ product_id: "p1", product_name: "Gear", quantity: 2, line_total_paise: 100000 }]
    }),
    // Not paid yet: ignored.
    order({ id: "b", payment_status: "pending", subtotal_paise: 999999 }),
    // Paid but cancelled: ignored.
    order({ id: "c", status: "cancelled", subtotal_paise: 777777 }),
    order({
        id: "d",
        subtotal_paise: 50000,
        total_paise: 50000,
        order_items: [{ product_id: "p2", product_name: "Stand", quantity: 1, line_total_paise: 50000 }]
    })
];

const REFUNDS = [
    {
        id: "r1",
        amount_paise: 5000,
        refund_status: "processed",
        refund_reason: "Damaged",
        requested_at: new Date().toISOString(),
        processed_at: new Date().toISOString(),
        payments: { order_id: "a", payment_method: "upi", orders: { order_number: "JP-a", placed_at: new Date().toISOString() } }
    }
];

const EXPENSES = [
    { id: "e1", category: "Raw Materials", amount_paise: 30000, expense_date: today() },
    { id: "e2", category: "Rent", amount_paise: 20000, expense_date: today() }
];

const PRODUCTS_WITH_COST = [
    { id: "p1", name: "Gear", sku: "JP1", cost_price_paise: 20000, base_price_paise: 50000, sale_price_paise: null, status: "active", categories: { name: "Parts" } },
    { id: "p2", name: "Stand", sku: "JP2", cost_price_paise: null, base_price_paise: 60000, sale_price_paise: 50000, status: "active", categories: null }
];

const sellerClient = (expenses = { data: EXPENSES, error: null }) =>
    createFakeSupabase({
        orders: { data: ORDERS, error: null },
        refunds: { data: REFUNDS, error: null },
        business_expenses: expenses
    });

describe("Seller analytics", () => {
    test("computes sales, profit and expense totals", async () => {
        mockAdmin.client = createFakeSupabase({ products: { data: PRODUCTS_WITH_COST, error: null } });

        const result = await getAnalytics(sellerClient(), { period: "monthly" });
        const { totals } = result;

        expect(totals.orders).toBe(2);
        expect(totals.units).toBe(3);
        expect(totals.gross_sales_paise).toBe(150000);
        expect(totals.discount_paise).toBe(10000);
        expect(totals.shipping_paise).toBe(5000);
        expect(totals.tax_paise).toBe(18000);
        expect(totals.refunds_paise).toBe(5000);
        // 150000 - 10000 - 5000
        expect(totals.net_sales_paise).toBe(135000);
        // net sales + shipping; tax is excluded
        expect(totals.revenue_paise).toBe(140000);
        // 2 x 20000 for the gear; the stand has no cost price
        expect(totals.cost_paise).toBe(40000);
        expect(totals.gross_profit_paise).toBe(100000);
        expect(totals.inventory_purchases_paise).toBe(30000);
        expect(totals.operating_expenses_paise).toBe(20000);
        // Raw materials are stock, so only rent reduces net profit.
        expect(totals.net_profit_paise).toBe(80000);
        // (revenue + refunds) / orders
        expect(totals.average_order_paise).toBe(72500);

        expect(result.missing_cost_units).toBe(1);
        expect(result.cost_prices_available).toBe(true);
        expect(result.sales).toHaveLength(2);
        expect(result.refunds[0]).toMatchObject({ order_number: "JP-a", amount_paise: 5000 });
        expect(result.expense_by_category[0]).toEqual({ category: "Raw Materials", amount_paise: 30000 });
    });

    test("puts this month's figures in the last monthly bucket", async () => {
        mockAdmin.client = createFakeSupabase({ products: { data: PRODUCTS_WITH_COST, error: null } });

        const { series } = await getAnalytics(sellerClient(), { period: "monthly" });
        const current = series[series.length - 1];

        expect(series).toHaveLength(12);
        expect(current.orders).toBe(2);
        expect(current.refunds_paise).toBe(5000);
        // (100000 - 10000 + 5000) + 50000 - 5000 refund
        expect(current.revenue_paise).toBe(140000);
        expect(current.cost_paise).toBe(40000);
        expect(current.expenses_paise).toBe(50000);
        expect(series.slice(0, -1).every((row) => row.orders === 0 && row.revenue_paise === 0)).toBe(true);
    });

    test("ranks products by revenue and flags unknown costs", async () => {
        mockAdmin.client = createFakeSupabase({ products: { data: PRODUCTS_WITH_COST, error: null } });

        const { products, catalogue } = await getAnalytics(sellerClient(), { period: "monthly" });

        expect(products.map((product) => product.name)).toEqual(["Gear", "Stand"]);
        expect(products[0]).toMatchObject({ units: 2, revenue_paise: 100000, cost_paise: 40000, cost_known: true });
        expect(products[1].cost_known).toBe(false);
        expect(catalogue.find((product) => product.id === "p2").price_paise).toBe(50000);
    });

    test("works before migration 033: no cost column and no expenses table", async () => {
        const withoutCost = PRODUCTS_WITH_COST.map(({ cost_price_paise, ...product }) => product);
        mockAdmin.client = createFakeSupabase({
            products: [
                { data: null, error: { code: "42703", message: "column products.cost_price_paise does not exist" } },
                { data: withoutCost, error: null }
            ]
        });

        const result = await getAnalytics(
            sellerClient({ data: null, error: { code: "PGRST205", message: "Could not find the table" } }),
            { period: "monthly" }
        );

        expect(result.cost_prices_available).toBe(false);
        expect(result.totals.cost_paise).toBe(0);
        expect(result.totals.expenses_paise).toBe(0);
        expect(result.expenses).toEqual([]);
        expect(result.totals.net_profit_paise).toBe(140000);
        expect(result.catalogue[0].cost_price_paise).toBeNull();
    });

    test("reports a clear error when orders cannot be read", async () => {
        mockAdmin.client = createFakeSupabase({ products: { data: [], error: null } });
        const client = createFakeSupabase({ orders: { data: null, error: { code: "42501", message: "permission denied" } } });

        await expect(getAnalytics(client, { period: "monthly" })).rejects.toMatchObject({ statusCode: 503 });
    });
});

describe("Analytics periods", () => {
    const now = new Date(2026, 11, 8); // Tue 8 Dec 2026

    test("weekly: 12 weeks starting on Monday, ending with the current week", () => {
        const buckets = buildBuckets("weekly", now);

        expect(buckets).toHaveLength(12);
        expect(buckets.every((bucket) => bucket.from.toLocaleDateString("en-US", { timeZone: "Asia/Kolkata", weekday: "short" }) === "Mon")).toBe(true);
        expect(buckets[11].from <= now && now < buckets[11].to).toBe(true);
    });

    test("monthly: 12 months ending with the current month", () => {
        const buckets = buildBuckets("monthly", now);

        expect(buckets).toHaveLength(12);
        expect(buckets[0].from).toEqual(new Date("2026-01-01T00:00:00+05:30"));
        expect(buckets[11].to).toEqual(new Date("2027-01-01T00:00:00+05:30"));
    });

    test("yearly: the last five years", () => {
        expect(buildBuckets("yearly", now).map((bucket) => bucket.label)).toEqual(["2022", "2023", "2024", "2025", "2026"]);
    });
});
