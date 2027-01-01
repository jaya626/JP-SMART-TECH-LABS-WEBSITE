const ApiError = require("../../utils/ApiError");

// ==========================================
// CUSTOM PRINT PRICING (seller-controlled)
// Stored in store_settings under the key "custom_print_pricing" and read
// by the customise page. Amounts are in paise.
//
// Price of one file:
//   unit  = max(minimum, (weight_g + wastage %) x material rate
//                        + print hours x machine rate (0 unless the seller sets one)
//                        + the seller's own charges per hour, gram or piece)
//   line  = unit x quantity, less the bulk discount for that quantity
// Order total = sum of lines + delivery charge + setup fee (0 unless set)
// + own charges per order, then own charges in percent on top of that.
// ==========================================

const MATERIAL_NAMES = ["PLA", "PETG", "ABS", "TPU", "Nylon", "Resin"];

// Rows of the price breakdown the customer can be shown.
const BREAKDOWN_ROWS = [
    "weight", "wastage", "supports", "printTime", "materialCost", "machineCost", "bulkDiscount", "deliveryCharge", "setupFee"
];

// What one of the seller's own charges (electricity, packing, GST...) is
// counted by. "percent" charges hold `percent`, the others `amountPaise`.
const CHARGE_UNITS = ["hour", "gram", "piece", "order", "percent"];
const MAX_CHARGES = 12;

const DEFAULTS = {
    materials: [
        { name: "PLA", ratePaisePerGram: 400, enabled: true },
        { name: "PETG", ratePaisePerGram: 500, enabled: true },
        { name: "ABS", ratePaisePerGram: 450, enabled: true },
        { name: "TPU", ratePaisePerGram: 700, enabled: true },
        { name: "Nylon", ratePaisePerGram: 900, enabled: true },
        { name: "Resin", ratePaisePerGram: 1000, enabled: true }
    ],
    wastagePercent: 5,
    machineRatePaisePerHour: 0,
    setupFeePaise: 0,
    deliveryChargePaise: 6900,
    minimumPricePaise: 4000,
    extraCharges: [],
    bulkTiers: [
        { minQty: 10, percent: 5 },
        { minQty: 50, percent: 10 },
        { minQty: 100, percent: 15 }
    ],
    show: {
        weight: true,
        wastage: true,
        supports: false,
        printTime: false,
        materialCost: true,
        machineCost: true,
        bulkDiscount: true,
        deliveryCharge: true,
        setupFee: true
    },
    note: "This is an estimate. We confirm the final price after checking your files."
};

const amount = (value, label, max = 10000000) => {
    const number = Number(value);
    if (!Number.isInteger(number) || number < 0 || number > max) {
        throw new ApiError(400, `${label} must be a whole amount between 0 and ${max / 100} rupees`);
    }
    return number;
};

// Saves from before wastage and delivery were priced charged machine time and
// a setup fee instead. Those two, and the rows shown, take the new defaults;
// the seller's rates, minimum price, bulk discounts and own charges stay.
const upgrade = (value) => {
    if (value.wastagePercent !== undefined) return value;
    const { machineRatePaisePerHour, setupFeePaise, show, ...kept } = value;
    return kept;
};

// Fills in anything missing from a stored value (older saves, new materials).
const normalize = (stored) => {
    const value = upgrade(stored && typeof stored === "object" ? stored : {});
    const byName = new Map((Array.isArray(value.materials) ? value.materials : []).map((item) => [item?.name, item]));

    return {
        materials: DEFAULTS.materials.map((material) => {
            const saved = byName.get(material.name) || {};
            return {
                name: material.name,
                ratePaisePerGram: Number.isInteger(saved.ratePaisePerGram) ? saved.ratePaisePerGram : material.ratePaisePerGram,
                enabled: typeof saved.enabled === "boolean" ? saved.enabled : material.enabled
            };
        }),
        wastagePercent: Number.isFinite(value.wastagePercent) ? value.wastagePercent : DEFAULTS.wastagePercent,
        deliveryChargePaise: Number.isInteger(value.deliveryChargePaise) ? value.deliveryChargePaise : DEFAULTS.deliveryChargePaise,
        machineRatePaisePerHour: Number.isInteger(value.machineRatePaisePerHour) ? value.machineRatePaisePerHour : DEFAULTS.machineRatePaisePerHour,
        setupFeePaise: Number.isInteger(value.setupFeePaise) ? value.setupFeePaise : DEFAULTS.setupFeePaise,
        minimumPricePaise: Number.isInteger(value.minimumPricePaise) ? value.minimumPricePaise : DEFAULTS.minimumPricePaise,
        extraCharges: Array.isArray(value.extraCharges) ? value.extraCharges : DEFAULTS.extraCharges,
        bulkTiers: Array.isArray(value.bulkTiers) ? value.bulkTiers : DEFAULTS.bulkTiers,
        show: Object.fromEntries(BREAKDOWN_ROWS.map((row) => [
            row,
            typeof value.show?.[row] === "boolean" ? value.show[row] : DEFAULTS.show[row]
        ])),
        note: typeof value.note === "string" ? value.note : DEFAULTS.note
    };
};

const sanitizeCharges = (input) => {
    const charges = Array.isArray(input) ? input : [];
    if (charges.length > MAX_CHARGES) throw new ApiError(400, `Up to ${MAX_CHARGES} extra charges are allowed`);

    const clean = charges.map((charge, index) => {
        const name = typeof charge?.name === "string" ? charge.name.trim().replace(/\s+/g, " ") : "";
        if (!name || name.length > 40) {
            throw new ApiError(400, `Extra charge ${index + 1}: enter a name of at most 40 characters`);
        }
        if (!CHARGE_UNITS.includes(charge.per)) {
            throw new ApiError(400, `${name}: choose what the charge is counted by`);
        }

        const base = { name, per: charge.per, show: charge.show !== false };
        if (charge.per === "percent") {
            const percent = Math.round(Number(charge.percent) * 100) / 100;
            if (!Number.isFinite(percent) || percent <= 0 || percent > 100) {
                throw new ApiError(400, `${name}: the percentage must be above 0 and at most 100`);
            }
            return { ...base, percent };
        }

        const amountPaise = amount(charge.amountPaise, name);
        if (amountPaise === 0) throw new ApiError(400, `${name}: enter an amount above 0, or remove the charge`);
        return { ...base, amountPaise };
    });

    if (new Set(clean.map((charge) => charge.name.toLowerCase())).size !== clean.length) {
        throw new ApiError(400, "Two extra charges have the same name");
    }
    return clean;
};

const sanitize = (input) => {
    const materials = Array.isArray(input.materials) ? input.materials : [];
    const byName = new Map(materials.map((item) => [item?.name, item]));

    const cleanMaterials = DEFAULTS.materials.map((material) => {
        const item = byName.get(material.name);
        if (!item) return { ...material };
        return {
            name: material.name,
            ratePaisePerGram: amount(item.ratePaisePerGram, `${material.name} rate per gram`, 100000),
            enabled: typeof item.enabled === "boolean" ? item.enabled : material.enabled
        };
    });

    if (!cleanMaterials.some((material) => material.enabled)) {
        throw new ApiError(400, "Keep at least one material switched on");
    }

    const tiers = Array.isArray(input.bulkTiers) ? input.bulkTiers : [];
    if (tiers.length > 6) throw new ApiError(400, "Up to 6 bulk discount steps are allowed");

    const cleanTiers = tiers.map((tier, index) => {
        const minQty = Number(tier?.minQty);
        const percent = Number(tier?.percent);
        if (!Number.isInteger(minQty) || minQty < 2 || minQty > 100000) {
            throw new ApiError(400, `Bulk step ${index + 1}: quantity must be between 2 and 100000`);
        }
        if (!Number.isFinite(percent) || percent <= 0 || percent > 90) {
            throw new ApiError(400, `Bulk step ${index + 1}: discount must be above 0% and at most 90%`);
        }
        return { minQty, percent: Math.round(percent * 100) / 100 };
    }).sort((a, b) => a.minQty - b.minQty);

    if (new Set(cleanTiers.map((tier) => tier.minQty)).size !== cleanTiers.length) {
        throw new ApiError(400, "Two bulk steps have the same quantity");
    }

    const wastagePercent = Math.round(Number(input.wastagePercent) * 100) / 100;
    if (!Number.isFinite(wastagePercent) || wastagePercent < 0 || wastagePercent > 100) {
        throw new ApiError(400, "Wastage must be between 0% and 100%");
    }

    const note = input.note === undefined || input.note === null ? "" : input.note;
    if (typeof note !== "string" || note.trim().length > 300) {
        throw new ApiError(400, "The note must be text of at most 300 characters");
    }

    return {
        materials: cleanMaterials,
        wastagePercent,
        deliveryChargePaise: amount(input.deliveryChargePaise, "Delivery charge"),
        machineRatePaisePerHour: amount(input.machineRatePaisePerHour, "Machine rate per hour", 1000000),
        setupFeePaise: amount(input.setupFeePaise, "Setup fee"),
        minimumPricePaise: amount(input.minimumPricePaise, "Minimum price"),
        extraCharges: sanitizeCharges(input.extraCharges),
        bulkTiers: cleanTiers,
        show: Object.fromEntries(BREAKDOWN_ROWS.map((row) => [
            row,
            typeof input.show?.[row] === "boolean" ? input.show[row] : DEFAULTS.show[row]
        ])),
        note: note.trim()
    };
};

module.exports = {
    SETTING_KEY: "custom_print_pricing",
    MATERIAL_NAMES,
    BREAKDOWN_ROWS,
    CHARGE_UNITS,
    DEFAULTS,
    normalize,
    sanitize
};
