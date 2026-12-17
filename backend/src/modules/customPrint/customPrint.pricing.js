const ApiError = require("../../utils/ApiError");

// ==========================================
// CUSTOM PRINT PRICING (seller-controlled)
// Stored in store_settings under the key "custom_print_pricing" and read
// by the customise page. Amounts are in paise.
//
// Price of one file:
//   unit  = max(minimum, weight_g x material rate + print hours x machine rate)
//   line  = unit x quantity, less the bulk discount for that quantity
// Order total = sum of lines + setup fee (once per order).
// ==========================================

const MATERIAL_NAMES = ["PLA", "PETG", "ABS", "TPU", "Nylon", "Resin"];

// Rows of the price breakdown the customer can be shown.
const BREAKDOWN_ROWS = ["weight", "printTime", "materialCost", "machineCost", "bulkDiscount", "setupFee"];

const DEFAULTS = {
    materials: [
        { name: "PLA", ratePaisePerGram: 400, enabled: true },
        { name: "PETG", ratePaisePerGram: 500, enabled: true },
        { name: "ABS", ratePaisePerGram: 450, enabled: true },
        { name: "TPU", ratePaisePerGram: 700, enabled: true },
        { name: "Nylon", ratePaisePerGram: 900, enabled: true },
        { name: "Resin", ratePaisePerGram: 1000, enabled: true }
    ],
    machineRatePaisePerHour: 6000,
    setupFeePaise: 9900,
    minimumPricePaise: 4000,
    bulkTiers: [
        { minQty: 10, percent: 5 },
        { minQty: 50, percent: 10 },
        { minQty: 100, percent: 15 }
    ],
    show: {
        weight: true,
        printTime: true,
        materialCost: true,
        machineCost: true,
        bulkDiscount: true,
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

// Fills in anything missing from a stored value (older saves, new materials).
const normalize = (stored) => {
    const value = stored && typeof stored === "object" ? stored : {};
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
        machineRatePaisePerHour: Number.isInteger(value.machineRatePaisePerHour) ? value.machineRatePaisePerHour : DEFAULTS.machineRatePaisePerHour,
        setupFeePaise: Number.isInteger(value.setupFeePaise) ? value.setupFeePaise : DEFAULTS.setupFeePaise,
        minimumPricePaise: Number.isInteger(value.minimumPricePaise) ? value.minimumPricePaise : DEFAULTS.minimumPricePaise,
        bulkTiers: Array.isArray(value.bulkTiers) ? value.bulkTiers : DEFAULTS.bulkTiers,
        show: Object.fromEntries(BREAKDOWN_ROWS.map((row) => [
            row,
            typeof value.show?.[row] === "boolean" ? value.show[row] : DEFAULTS.show[row]
        ])),
        note: typeof value.note === "string" ? value.note : DEFAULTS.note
    };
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

    const note = input.note === undefined || input.note === null ? "" : input.note;
    if (typeof note !== "string" || note.trim().length > 300) {
        throw new ApiError(400, "The note must be text of at most 300 characters");
    }

    return {
        materials: cleanMaterials,
        machineRatePaisePerHour: amount(input.machineRatePaisePerHour, "Machine rate per hour", 1000000),
        setupFeePaise: amount(input.setupFeePaise, "Setup fee"),
        minimumPricePaise: amount(input.minimumPricePaise, "Minimum price"),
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
    DEFAULTS,
    normalize,
    sanitize
};
