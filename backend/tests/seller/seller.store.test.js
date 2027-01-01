// Expected database errors are logged by fail(); keep test output quiet.
beforeAll(() => jest.spyOn(console, "error").mockImplementation(() => {}));
afterAll(() => console.error.mockRestore());

const { createFakeSupabase } = require("./fakeSupabase");

jest.mock("../../src/database/supabase", () => ({ supabaseAdmin: {} }));

const { SETTINGS, getSettings, saveSetting, maskAccount } = require("../../src/modules/seller/seller.store.service");

const filament = (overrides = {}) => ({
    name: "PLA",
    color: "Black",
    colorCode: "#000000",
    diameter: "1.75",
    pricePaise: 120000,
    ...overrides
});

const sanitizeFilaments = (items) => SETTINGS.filaments.sanitize({ items }, SETTINGS.filaments.defaults, null);

describe("Filament settings", () => {
    test("keeps known fields and fills defaults", () => {
        const [item] = sanitizeFilaments([{ ...filament(), unexpected: "dropped" }]).items;

        expect(item).toMatchObject({
            name: "PLA",
            color: "Black",
            colorCode: "#000000",
            pricePaise: 120000,
            minPricePaise: 0,
            minQty: 1,
            enabled: true
        });
        expect(item.id).toEqual(expect.any(String));
        expect(item).not.toHaveProperty("unexpected");
    });

    test("keeps a valid id and rounds the minimum quantity to 2 decimals", () => {
        const [item] = sanitizeFilaments([filament({ id: "fil-1", minQty: 0.255, minPricePaise: 5000 })]).items;

        expect(item.id).toBe("fil-1");
        expect(item.minQty).toBe(0.26);
        expect(item.minPricePaise).toBe(5000);
    });

    test.each([
        [{ pricePaise: -1 }, /price must be zero or more/],
        [{ pricePaise: 10.5 }, /price must be zero or more/],
        [{ minPricePaise: -5 }, /minimum order price/],
        [{ minQty: 0 }, /minimum quantity/],
        [{ minQty: 2000 }, /minimum quantity/],
        [{ colorCode: "black" }, /colour code/],
        [{ name: "" }, /material is required/]
    ])("rejects %p", (overrides, message) => {
        expect(() => sanitizeFilaments([filament(overrides)])).toThrow(message);
    });

    test("rejects more than 100 filaments", () => {
        expect(() => sanitizeFilaments(Array.from({ length: 101 }, () => filament()))).toThrow(/Up to 100/);
    });
});

describe("Bank settings", () => {
    const sanitizeBank = (value, previous = null) => SETTINGS.bank.sanitize(value, SETTINGS.bank.defaults, previous);
    const bank = { accountHolder: "JP Labs", bankName: "SBI", accountNumber: "1234 5678 9012", ifsc: "sbin0001234" };

    test("normalises the account number and IFSC", () => {
        expect(sanitizeBank(bank)).toMatchObject({ accountNumber: "123456789012", ifsc: "SBIN0001234", accountType: "Current Account" });
    });

    test("keeps the saved account number when the field is left blank", () => {
        expect(sanitizeBank({ ...bank, accountNumber: "" }, { accountNumber: "999988887777" }).accountNumber).toBe("999988887777");
    });

    test("rejects a mismatched confirmation and a bad IFSC", () => {
        expect(() => sanitizeBank({ ...bank, confirmAccountNumber: "000" })).toThrow(/do not match/);
        expect(() => sanitizeBank({ ...bank, ifsc: "SBIN1234" })).toThrow(/IFSC/);
    });

    test("masks all but the last four digits", () => {
        expect(maskAccount("123456789012")).toBe("XXXXXXXX9012");
        expect(maskAccount("")).toBe("");
    });
});

describe("Payment method settings", () => {
    test("refuses to switch every method off", () => {
        const methods = SETTINGS.payment_methods.defaults.methods.map((method) => ({ id: method.id, enabled: false }));

        expect(() => SETTINGS.payment_methods.sanitize({ methods }, SETTINGS.payment_methods.defaults)).toThrow(/at least one/);
    });

    test("offers two modes, online and Cash on Delivery, both on by default", () => {
        expect(SETTINGS.payment_methods.defaults.methods.map(({ id, enabled }) => [id, enabled])).toEqual([
            ["online", true],
            ["cod", true]
        ]);
    });

    test("saves the two switches as sent", () => {
        const saved = SETTINGS.payment_methods.sanitize({ methods: [{ id: "online", enabled: false }, { id: "cod", enabled: true }] });

        expect(saved.methods.map(({ id, enabled }) => [id, enabled])).toEqual([["online", false], ["cod", true]]);
    });

    test("reads old per-method settings as the two modes", () => {
        const old = {
            methods: [
                { id: "upi", enabled: false },
                { id: "card", enabled: true },
                { id: "netbanking", enabled: false },
                { id: "wallet", enabled: false },
                { id: "cod", enabled: false }
            ]
        };

        expect(SETTINGS.payment_methods.normalize(old).methods.map(({ id, enabled }) => [id, enabled])).toEqual([
            ["online", true],
            ["cod", false]
        ]);
    });
});

describe("Shipping charge settings", () => {
    const sanitizeShipping = (value) => SETTINGS.shipping.sanitize(value, SETTINGS.shipping.defaults, null);

    test("defaults to free shipping", () => {
        expect(SETTINGS.shipping.defaults).toEqual({ chargePaise: 0, freeAbovePaise: 0 });
    });

    test("keeps a charge and a free-shipping amount in paise", () => {
        expect(sanitizeShipping({ chargePaise: 4900, freeAbovePaise: 99900 })).toEqual({ chargePaise: 4900, freeAbovePaise: 99900 });
        expect(sanitizeShipping({ chargePaise: "", freeAbovePaise: null })).toEqual({ chargePaise: 0, freeAbovePaise: 0 });
    });

    test("rejects negative, fractional or huge amounts", () => {
        expect(() => sanitizeShipping({ chargePaise: -100 })).toThrow(/Shipping charge/);
        expect(() => sanitizeShipping({ chargePaise: 49.5 })).toThrow(/Shipping charge/);
        expect(() => sanitizeShipping({ freeAbovePaise: 10000001 })).toThrow(/Free shipping/);
    });
});

describe("Settings before migration 033", () => {
    test("reading falls back to defaults when the table is missing", async () => {
        const client = createFakeSupabase({ store_settings: { data: null, error: { code: "42P01", message: "relation does not exist" } } });

        const settings = await getSettings(client);

        expect(settings.filaments).toEqual({ items: [], updatedAt: null });
        expect(settings.notifications.channels.orders).toEqual({ web: true, device: true, email: true, telegram: true, whatsapp: true });
    });

    test("saving explains that the database update is needed", async () => {
        const client = createFakeSupabase({ store_settings: { data: null, error: { code: "PGRST205", message: "Could not find the table" } } });

        await expect(saveSetting(client, "user-1", "filaments", { items: [filament()] })).rejects.toMatchObject({
            statusCode: 503,
            message: expect.stringMatching(/migration 033/)
        });
    });
});

describe("custom print pricing saved before wastage and delivery", () => {
    test("the seller's form opens with the new charges, not the old fees", async () => {
        const rows = [{ key: "custom_print_pricing", value: { machineRatePaisePerHour: 6000, setupFeePaise: 9900 }, updated_at: null }];
        const client = { from: () => ({ select: async () => ({ data: rows, error: null }) }) };

        expect((await getSettings(client)).custom_print_pricing).toMatchObject({
            wastagePercent: 5, deliveryChargePaise: 6900, machineRatePaisePerHour: 0, setupFeePaise: 0
        });
    });
});
