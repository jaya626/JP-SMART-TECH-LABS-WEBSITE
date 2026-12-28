// Personalised products (migration 041). The seller lists what the customer
// must provide (text, photo or video); every item on the list is mandatory.
//
// products.customization_fields: [{ id, type, label, help, maxLength }]
// cart_items / order_items.customization:
//   { items: [{ field_id, type, label, value }                 text
//             { field_id, type, label, path, name, size }] }   photo, video

const FIELD_TYPES = ["text", "image", "video"];
const MAX_FIELDS = 5;
const MAX_VIDEO_FIELDS = 1;
const MAX_TEXT_LENGTH = 500;
const DEFAULT_TEXT_LENGTH = 100;
const FIELD_ID = /^[A-Za-z0-9-]{1,40}$/;

const trimmed = (value) => (typeof value === "string" ? value.trim() : "");

// The seller's list, cleaned. Throws an Error with a message for the seller.
const cleanFields = (fields) => {
    if (!Array.isArray(fields) || fields.length > MAX_FIELDS) {
        throw new Error(`Ask the customer for up to ${MAX_FIELDS} details`);
    }

    const ids = new Set();

    const cleaned = fields.map((field) => {
        if (!FIELD_ID.test(field?.id || "") || ids.has(field.id)) {
            throw new Error("Each customer detail needs its own ID");
        }
        ids.add(field.id);

        if (!FIELD_TYPES.includes(field.type)) {
            throw new Error("Choose text, photo or video for each customer detail");
        }

        const label = trimmed(field.label);
        if (!label || label.length > 80) {
            throw new Error("Each customer detail needs a label (up to 80 characters)");
        }

        const help = trimmed(field.help);
        if (help.length > 200) {
            throw new Error("Instructions cannot exceed 200 characters");
        }

        const result = { id: field.id, type: field.type, label, help };

        if (field.type === "text") {
            const maxLength = Number(field.maxLength ?? DEFAULT_TEXT_LENGTH);
            if (!Number.isInteger(maxLength) || maxLength < 1 || maxLength > MAX_TEXT_LENGTH) {
                throw new Error(`The text limit must be between 1 and ${MAX_TEXT_LENGTH} characters`);
            }
            result.maxLength = maxLength;
        }

        return result;
    });

    if (cleaned.filter((field) => field.type === "video").length > MAX_VIDEO_FIELDS) {
        throw new Error("Ask for one video at most");
    }

    return cleaned;
};

// What a customer must provide for this product ([] for a normal product).
const requiredFields = (product) =>
    product?.is_customizable && Array.isArray(product.customization_fields)
        ? product.customization_fields
        : [];

const customizationItems = (customization) =>
    Array.isArray(customization?.items) ? customization.items : [];

// True when every required detail has an answer of the right type.
const isComplete = (customization, fields) =>
    fields.every((field) =>
        customizationItems(customization).some(
            (item) => item?.field_id === field.id && item.type === field.type && Boolean(item.value || item.path)
        )
    );

const isMissingCustomizationColumn = (error) =>
    ["42703", "PGRST204"].includes(error?.code) &&
    String(error.message || "").includes("customization_fields");

const withoutCustomizationColumn = (select) => select.replace(/customization_fields,\s*/g, "");

// Runs a select; until migration 041 is applied it is repeated without the
// new column, so the shop and cart keep working.
const selectWithCustomization = async (run, select) => {
    const result = await run(select);
    return isMissingCustomizationColumn(result.error)
        ? run(withoutCustomizationColumn(select))
        : result;
};

module.exports = {
    MAX_FIELDS,
    cleanFields,
    requiredFields,
    customizationItems,
    isComplete,
    isMissingCustomizationColumn,
    withoutCustomizationColumn,
    selectWithCustomization
};
