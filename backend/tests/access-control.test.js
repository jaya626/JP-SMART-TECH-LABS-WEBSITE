// Access-control regression checks (security review W-07).
//
// 1. Every table a migration creates must also have row level security
//    enabled in a migration, so a new table is never readable by every
//    signed-in user by mistake.
// 2. Customer address, order and invoice queries must be filtered by the
//    signed-in user's id, as well as by RLS, so one customer cannot reach
//    another customer's records by guessing an id.

const fs = require("fs");
const path = require("path");

jest.mock("../src/database/supabase", () => ({
    supabaseAdmin: { from: jest.fn(() => { throw new Error("admin client not expected here"); }) }
}));

const { createFakeSupabase } = require("./seller/fakeSupabase");
const accountService = require("../src/modules/account/account.service");

const MIGRATIONS = path.join(__dirname, "../src/database/migrations");

const readMigrations = () =>
    fs.readdirSync(MIGRATIONS)
        .filter((name) => name.endsWith(".sql"))
        .map((name) => fs.readFileSync(path.join(MIGRATIONS, name), "utf8"))
        .join("\n")
        // Drop comments and fold whitespace so statements split over lines still match.
        .replace(/--[^\n]*/g, " ")
        .replace(/\/\*[\s\S]*?\*\//g, " ")
        .replace(/\s+/g, " ")
        .toLowerCase();

describe("migrations: row level security", () => {
    const sql = readMigrations();
    const created = [...sql.matchAll(/create table (?:if not exists )?(?:public\.)?([a-z_]+)/g)].map((m) => m[1]);
    const secured = new Set(
        [...sql.matchAll(/alter table (?:if exists )?(?:only )?(?:public\.)?([a-z_]+) enable row level security/g)].map((m) => m[1])
    );

    test("the migrations create tables", () => {
        expect(created.length).toBeGreaterThan(20);
    });

    test("every created table enables row level security", () => {
        const missing = [...new Set(created)].filter((table) => !secured.has(table));
        expect(missing).toEqual([]);
    });
});

const USER = "11111111-1111-4111-8111-111111111111";
const OTHER_ID = "22222222-2222-4222-8222-222222222222";

// Every query on the given table must carry eq("user_id", USER).
const expectOwnerScoped = (calls, table) => {
    const tableCalls = calls.filter((call) => call.table === table);
    expect(tableCalls.length).toBeGreaterThan(0);
    for (const call of tableCalls) {
        const scoped = call.steps.some(([method, column, value]) => method === "eq" && column === "user_id" && value === USER);
        const isInsert = call.steps.some(([method]) => method === "insert");
        if (!isInsert) expect({ table, steps: call.steps, scoped }).toMatchObject({ scoped: true });
    }
};

// The service may reject (for example "Address not found"); only the
// queries it sent matter here.
const run = async (fn) => {
    try {
        await fn();
    } catch {
        // expected for records that do not belong to the caller
    }
};

describe("customer records are scoped to the signed-in user", () => {
    test("listing addresses", async () => {
        const supabase = createFakeSupabase({ addresses: { data: [], error: null } });
        await run(() => accountService.listAddresses(supabase, USER));
        expectOwnerScoped(supabase.calls, "addresses");
    });

    test("updating another customer's address", async () => {
        const supabase = createFakeSupabase({ addresses: { data: null, error: null } });
        await run(() => accountService.updateAddress(supabase, USER, OTHER_ID, { fullName: "X" }));
        expectOwnerScoped(supabase.calls, "addresses");
    });

    test("deleting another customer's address", async () => {
        const supabase = createFakeSupabase({ addresses: { data: null, error: null } });
        await run(() => accountService.deleteAddress(supabase, USER, OTHER_ID));
        expectOwnerScoped(supabase.calls, "addresses");
    });

    test("setting another customer's address as default", async () => {
        const supabase = createFakeSupabase({ addresses: { data: null, error: null } });
        await run(() => accountService.setDefaultAddress(supabase, USER, OTHER_ID));
        expectOwnerScoped(supabase.calls, "addresses");
    });

    test("listing orders", async () => {
        const supabase = createFakeSupabase({ orders: { data: [], error: null } });
        await run(() => accountService.listOrders(supabase, USER));
        expectOwnerScoped(supabase.calls, "orders");
    });
});
