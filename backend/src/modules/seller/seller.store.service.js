const crypto = require("crypto");
const { supabaseAdmin } = require("../../database/supabase");
const ApiError = require("../../utils/ApiError");
const { fail, requireRow, isMissingTable } = require("./seller.helpers");
const customPrintPricing = require("../customPrint/customPrint.pricing");
const { normalizeSettings, sanitizeSettings } = require("../../services/sellerNotifications");

// ==========================================
// STORE SETTINGS
// Each group is one row in store_settings: { key, value }.
// Every group has a sanitiser that keeps only known fields and
// rejects bad values, so the stored JSON stays predictable.
// ==========================================

const text = (value, max, label, { required = false } = {}) => {
    if (value === undefined || value === null) value = "";
    if (typeof value !== "string") throw new ApiError(400, `${label} must be text`);
    const trimmed = value.trim();
    if (required && !trimmed) throw new ApiError(400, `${label} is required`);
    if (trimmed.length > max) throw new ApiError(400, `${label} must be at most ${max} characters`);
    return trimmed;
};

const bool = (value, fallback) => (typeof value === "boolean" ? value : fallback);

const match = (value, pattern, label) => {
    if (value && !pattern.test(value)) throw new ApiError(400, `${label} is not valid`);
    return value;
};

// GST slab included in product prices; 0 means invoices show no tax breakup.
const GST_RATES = [0, 5, 18, 40];
const gstRate = (value) => {
    if (value === undefined || value === null || value === "") return 0;
    const rate = Number(value);
    if (!GST_RATES.includes(rate)) throw new ApiError(400, "GST rate must be 0, 5, 18 or 40");
    return rate;
};

// Two checkout modes. "online" is handled by Razorpay (UPI, cards, net
// banking and wallets); "cod" places the order straight away.
const DEFAULT_PAYMENT_METHODS = [
    { id: "online", name: "Online payment", description: "UPI, cards, net banking and wallets through Razorpay", enabled: true },
    { id: "cod", name: "Cash on Delivery", description: "The order is placed now and paid when it is delivered", enabled: true }
];

// Before the two-mode switch, online payment was split into four methods.
const LEGACY_ONLINE_IDS = ["upi", "card", "netbanking", "wallet"];

// Turns any stored list (old or new) into the two current modes.
const normalizePaymentMethods = (stored) => {
    const list = Array.isArray(stored) ? stored : [];
    const byId = new Map(list.map((method) => [method?.id, method?.enabled]));
    const legacyOnline = list.filter((method) => LEGACY_ONLINE_IDS.includes(method?.id));

    return DEFAULT_PAYMENT_METHODS.map((method) => {
        let enabled = byId.get(method.id);
        if (method.id === "online" && typeof enabled !== "boolean" && legacyOnline.length > 0) {
            enabled = legacyOnline.some((item) => item.enabled === true);
        }
        return { ...method, enabled: typeof enabled === "boolean" ? enabled : method.enabled };
    });
};

// Amounts in paise: whole rupees up to Rs. 1,00,000.
const paise = (value, label) => {
    if (value === undefined || value === null || value === "") return 0;
    const amount = Number(value);
    if (!Number.isInteger(amount) || amount < 0 || amount > 10000000) {
        throw new ApiError(400, `${label} must be between 0 and 100000 rupees`);
    }
    return amount;
};

const SETTINGS = {
    store_profile: {
        defaults: {
            storeName: "JP SMART TECH LABS",
            storeDescription: "",
            storeUrl: "",
            supportEmail: "",
            supportPhone: "",
            currency: "INR",
            language: "English",
            shippingProcessing: "2-3 business days",
            returnPolicy: "7 days",
            storeVisibility: true,
            acceptOrders: true
        },
        sanitize: (v, d) => ({
            storeName: text(v.storeName, 120, "Store name", { required: true }),
            storeDescription: text(v.storeDescription, 1000, "Store description"),
            storeUrl: match(text(v.storeUrl, 200, "Store URL"), /^https?:\/\/\S+$/i, "Store URL"),
            supportEmail: match(text(v.supportEmail, 255, "Support email").toLowerCase(), /^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Support email"),
            supportPhone: match(text(v.supportPhone, 20, "Support phone").replace(/[\s\-()]/g, ""), /^\+?[0-9]{10,15}$/, "Support phone"),
            currency: "INR",
            language: text(v.language, 40, "Language") || d.language,
            shippingProcessing: text(v.shippingProcessing, 60, "Processing time"),
            returnPolicy: text(v.returnPolicy, 200, "Return policy"),
            storeVisibility: bool(v.storeVisibility, d.storeVisibility),
            acceptOrders: bool(v.acceptOrders, d.acceptOrders)
        })
    },

    owner_profile: {
        defaults: { designation: "Store Owner", bio: "" },
        sanitize: (v) => ({
            designation: text(v.designation, 80, "Designation"),
            bio: text(v.bio, 500, "Bio")
        })
    },

    business: {
        defaults: {
            businessName: "JP SMART TECH LABS",
            businessType: "3D Printing & Prototyping",
            gstin: "", pan: "", website: "",
            address: "", city: "", state: "", pincode: "", country: "India",
            // Invoices: GST included in prices (0 = not shown) and the default HSN code.
            gstRate: 0, defaultHsn: ""
        },
        sanitize: (v) => ({
            businessName: text(v.businessName, 150, "Business name", { required: true }),
            businessType: text(v.businessType, 100, "Business type"),
            gstin: match(text(v.gstin, 15, "GSTIN").toUpperCase(), /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, "GSTIN"),
            pan: match(text(v.pan, 10, "PAN").toUpperCase(), /^[A-Z]{5}[0-9]{4}[A-Z]$/, "PAN"),
            website: match(text(v.website, 200, "Website"), /^https?:\/\/\S+$/i, "Website"),
            address: text(v.address, 255, "Address"),
            city: text(v.city, 100, "City"),
            state: text(v.state, 100, "State"),
            pincode: match(text(v.pincode, 6, "PIN code"), /^[1-9][0-9]{5}$/, "PIN code"),
            country: text(v.country, 60, "Country") || "India",
            gstRate: gstRate(v.gstRate),
            defaultHsn: match(text(v.defaultHsn, 8, "HSN code"), /^[0-9]{4,8}$/, "HSN code")
        })
    },

    // The full account number is stored but never returned; see readBank.
    bank: {
        defaults: { accountHolder: "", bankName: "", accountNumber: "", ifsc: "", accountType: "Current Account" },
        sanitize: (v, d, previous) => {
            let accountNumber = text(v.accountNumber, 18, "Account number").replace(/\s/g, "");

            if (!accountNumber) {
                accountNumber = previous?.accountNumber || "";
            } else {
                match(accountNumber, /^[0-9]{9,18}$/, "Account number");
                if (v.confirmAccountNumber !== undefined &&
                    String(v.confirmAccountNumber).replace(/\s/g, "") !== accountNumber) {
                    throw new ApiError(400, "Account numbers do not match");
                }
            }

            const accountType = text(v.accountType, 40, "Account type") || d.accountType;
            if (!["Current Account", "Savings Account"].includes(accountType)) {
                throw new ApiError(400, "Account type must be Current Account or Savings Account");
            }

            return {
                accountHolder: text(v.accountHolder, 120, "Account holder"),
                bankName: text(v.bankName, 120, "Bank name"),
                accountNumber,
                ifsc: match(text(v.ifsc, 11, "IFSC").toUpperCase(), /^[A-Z]{4}0[A-Z0-9]{6}$/, "IFSC"),
                accountType
            };
        }
    },

    // Where each kind of seller notification goes, the Telegram chat and WhatsApp number.
    notifications: {
        defaults: {},
        normalize: normalizeSettings,
        sanitize: (v) => sanitizeSettings(v)
    },

    payment_methods: {
        // codMaxPaise: largest Cash on Delivery order; 0 = no maximum.
        defaults: { methods: DEFAULT_PAYMENT_METHODS, codMaxPaise: 0 },
        normalize: (value) => ({ ...value, methods: normalizePaymentMethods(value.methods) }),
        sanitize: (v) => {
            const methods = normalizePaymentMethods(v.methods);

            if (!methods.some((method) => method.enabled)) {
                throw new ApiError(400, "Keep at least one payment method switched on");
            }

            return { methods, codMaxPaise: paise(v.codMaxPaise, "Cash on Delivery maximum") };
        }
    },

    // Shipping charge added to every order. A delivery location can set its
    // own charge, which then replaces this one for that area.
    shipping: {
        defaults: { chargePaise: 0, freeAbovePaise: 0 },
        sanitize: (v) => ({
            chargePaise: paise(v.chargePaise, "Shipping charge"),
            freeAbovePaise: paise(v.freeAbovePaise, "Free shipping amount")
        })
    },

    // Rates and visible price lines for the customise page (STL quotes).
    custom_print_pricing: {
        // normalize fills in the defaults itself: it must see what was really saved
        // to tell older saves apart.
        defaults: {},
        normalize: customPrintPricing.normalize,
        sanitize: (v) => customPrintPricing.sanitize(v)
    },

    filaments: {
        defaults: { items: [] },
        sanitize: (v) => {
            const items = Array.isArray(v.items) ? v.items : [];
            if (items.length > 100) throw new ApiError(400, "Up to 100 filament options are allowed");

            return {
                items: items.map((item, index) => {
                    const label = `Filament ${index + 1}`;
                    const pricePaise = Number(item.pricePaise);
                    const minPricePaise = Number(item.minPricePaise ?? 0);
                    // Minimum quantity in kg; up to two decimal places (e.g. 0.25).
                    const minQty = Math.round(Number(item.minQty ?? 1) * 100) / 100;

                    if (!Number.isInteger(pricePaise) || pricePaise < 0) {
                        throw new ApiError(400, `${label}: price must be zero or more`);
                    }
                    if (!Number.isInteger(minPricePaise) || minPricePaise < 0) {
                        throw new ApiError(400, `${label}: minimum order price must be zero or more`);
                    }
                    if (!Number.isFinite(minQty) || minQty < 0.01 || minQty > 1000) {
                        throw new ApiError(400, `${label}: minimum quantity must be between 0.01 and 1000 kg`);
                    }

                    return {
                        id: typeof item.id === "string" && /^[a-zA-Z0-9-]{1,40}$/.test(item.id) ? item.id : crypto.randomUUID(),
                        name: text(item.name, 40, `${label} material`, { required: true }),
                        color: text(item.color, 40, `${label} colour`, { required: true }),
                        colorCode: match(text(item.colorCode, 7, `${label} colour code`) || "#FFFFFF", /^#[0-9A-Fa-f]{6}$/, `${label} colour code`),
                        diameter: text(String(item.diameter ?? "1.75"), 10, `${label} diameter`),
                        pricePaise,
                        minPricePaise,
                        minQty,
                        enabled: bool(item.enabled, true)
                    };
                })
            };
        }
    }
};

const SETTING_KEYS = Object.keys(SETTINGS);

const maskAccount = (number) =>
    number ? `${"X".repeat(Math.max(0, number.length - 4))}${number.slice(-4)}` : "";

// Bank details are returned without the full account number.
const publicValue = (key, value) => {
    if (key !== "bank") return value;
    const { accountNumber, ...rest } = value;
    return { ...rest, accountNumberMasked: maskAccount(accountNumber), hasAccountNumber: Boolean(accountNumber) };
};

const getSettings = async (supabase) => {
    const { data, error } = await supabase
        .from("store_settings")
        .select("key, value, updated_at");

    // Before migration 033 the table is missing: show the defaults.
    if (error && !isMissingTable(error)) fail(error, "Unable to load store settings");

    const stored = Object.fromEntries((data || []).map((row) => [row.key, row]));

    return Object.fromEntries(
        SETTING_KEYS.map((key) => {
            const merged = { ...SETTINGS[key].defaults, ...(stored[key]?.value || {}) };
            const value = SETTINGS[key].normalize ? SETTINGS[key].normalize(merged) : merged;
            return [key, { ...publicValue(key, value), updatedAt: stored[key]?.updated_at || null }];
        })
    );
};

const saveSetting = async (supabase, userId, key, input) => {
    const definition = SETTINGS[key];
    if (!definition) throw new ApiError(404, "Unknown settings group");
    if (!input || typeof input !== "object" || Array.isArray(input)) {
        throw new ApiError(400, "Settings must be an object");
    }

    const { data: existing, error: readError } = await supabase
        .from("store_settings")
        .select("value")
        .eq("key", key)
        .maybeSingle();

    if (readError) fail(readError, "Unable to load store settings");

    const value = definition.sanitize(input, definition.defaults, existing?.value || null);

    const { data, error } = await supabase
        .from("store_settings")
        .upsert({ key, value, updated_by: userId }, { onConflict: "key" })
        .select("key, value, updated_at");

    if (error) fail(error, "Unable to save store settings");

    const row = requireRow(data, "Settings not saved");
    return { ...publicValue(key, row.value), updatedAt: row.updated_at };
};

// ==========================================
// DELIVERY ZONES
// ==========================================

const listDeliveryZones = async (supabase) => {
    const { data, error } = await supabase
        .from("delivery_zones")
        .select("*")
        .order("match_type", { ascending: true })
        .order("match_value", { ascending: true });

    if (isMissingTable(error)) return [];
    if (error) fail(error, "Unable to load delivery locations");
    return data || [];
};

const toZoneRow = (input) => {
    const map = {
        name: "name",
        matchType: "match_type",
        matchValue: "match_value",
        chargePaise: "charge_paise",
        freeAbovePaise: "free_above_paise",
        minDays: "min_days",
        maxDays: "max_days",
        codAvailable: "cod_available",
        isActive: "is_active"
    };

    const row = {};
    for (const [key, column] of Object.entries(map)) {
        if (input[key] !== undefined) row[column] = input[key];
    }
    return row;
};

const createDeliveryZone = async (supabase, input) => {
    const { data, error } = await supabase
        .from("delivery_zones")
        .insert(toZoneRow(input))
        .select("*")
        .single();

    if (error) {
        if (error.code === "23505") throw new ApiError(409, "A delivery rule for this location already exists");
        fail(error, "Unable to save delivery location");
    }
    return data;
};

const updateDeliveryZone = async (supabase, zoneId, input) => {
    const row = toZoneRow(input);
    if (Object.keys(row).length === 0) throw new ApiError(400, "No changes were provided");

    const { data, error } = await supabase
        .from("delivery_zones")
        .update(row)
        .eq("id", zoneId)
        .select("*");

    if (error) {
        if (error.code === "23505") throw new ApiError(409, "A delivery rule for this location already exists");
        fail(error, "Unable to update delivery location");
    }
    return requireRow(data, "Delivery location not found");
};

const deleteDeliveryZone = async (supabase, zoneId) => {
    const { data, error } = await supabase
        .from("delivery_zones")
        .delete()
        .eq("id", zoneId)
        .select("id");

    if (error) fail(error, "Unable to delete delivery location");
    requireRow(data, "Delivery location not found");
    return { id: zoneId, deleted: true };
};

// ==========================================
// SELLER PROFILE (name and phone on profiles)
// ==========================================

const PROFILE_COLUMNS = "id, full_name, email, phone, role, avatar_url, created_at, updated_at";

const getSellerProfile = async (userId) => {
    const { data, error } = await supabaseAdmin
        .from("profiles")
        .select(PROFILE_COLUMNS)
        .eq("id", userId)
        .maybeSingle();

    if (error) fail(error, "Unable to load profile");
    return requireRow(data, "Profile not found");
};

const updateSellerProfile = async (userId, { fullName, phone }) => {
    const { data, error } = await supabaseAdmin
        .from("profiles")
        .update({ full_name: fullName, phone: phone || null })
        .eq("id", userId)
        .select(PROFILE_COLUMNS);

    if (error) fail(error, "Unable to update profile");
    return requireRow(data, "Profile not found");
};

module.exports = {
    SETTING_KEYS,
    SETTINGS,
    getSettings,
    saveSetting,
    listDeliveryZones,
    createDeliveryZone,
    updateDeliveryZone,
    deleteDeliveryZone,
    getSellerProfile,
    updateSellerProfile,
    maskAccount
};
