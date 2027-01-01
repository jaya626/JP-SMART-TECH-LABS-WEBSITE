const { body } = require("express-validator");

const { INDIAN_MOBILE, PHONE_MESSAGE, compactPhone } = require("../../utils/phone");

// Multipart forms send every field as text, so numbers are converted here.
const optionalText = (field, max, label) =>
    body(field)
        .optional({ values: "falsy" })
        .isString()
        .withMessage(`${label} must be text`)
        .bail()
        .trim()
        .isLength({ max })
        .withMessage(`${label} must be at most ${max} characters`);

const BULK_MIN_QUANTITY = 20;
const MAX_BULK_ITEMS = 20;

// Products of a bulk order: JSON text, [{ productId, quantity }].
const readBulkItems = (raw) => {
    const list = JSON.parse(raw);
    const valid = Array.isArray(list) && list.length > 0 && list.length <= MAX_BULK_ITEMS && list.every((item) =>
        /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(item?.productId) &&
        Number.isInteger(item.quantity) && item.quantity >= BULK_MIN_QUANTITY && item.quantity <= 100000);
    if (!valid || new Set(list.map((item) => item.productId.toLowerCase())).size !== list.length) throw new Error("Invalid items");
    return list.map(({ productId, quantity }) => ({ productId: productId.toLowerCase(), quantity }));
};

const createServiceRequestValidator = [
    body("title")
        .isString()
        .withMessage("Project title is required")
        .bail()
        .trim()
        .isLength({ min: 3, max: 200 })
        .withMessage("Project title must contain 3 to 200 characters"),

    body("description")
        .isString()
        .withMessage("Please describe what you need")
        .bail()
        .trim()
        .isLength({ min: 10, max: 2000 })
        .withMessage("Description must contain 10 to 2000 characters"),

    optionalText("service", 60, "Service"),
    optionalText("material", 50, "Material"),
    optionalText("color", 40, "Colour"),
    optionalText("notes", 1000, "Notes"),

    // Bulk orders (service "bulk-order")
    body("productId").optional({ values: "falsy" }).isUUID().withMessage("Invalid product"),
    optionalText("productName", 200, "Product name"),
    body("items")
        .optional({ values: "falsy" })
        .customSanitizer((value) => {
            try {
                return readBulkItems(value);
            } catch {
                return "invalid";
            }
        })
        .custom((value, { req }) => Array.isArray(value) && req.body.service === "bulk-order")
        .withMessage(`Choose up to ${MAX_BULK_ITEMS} products, with at least ${BULK_MIN_QUANTITY} pieces of each`),
    body("referenceLink")
        .optional({ values: "falsy" })
        .trim()
        .isLength({ max: 500 })
        .isURL({ protocols: ["http", "https"], require_protocol: true })
        .withMessage("Enter a full link, starting with https://"),
    optionalText("companyName", 150, "Company name"),
    optionalText("deliveryCity", 100, "Delivery city"),
    body("gstin")
        .optional({ values: "falsy" })
        .trim()
        .toUpperCase()
        .matches(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/)
        .withMessage("Enter a valid 15-character GSTIN"),
    body("phone")
        .optional({ values: "falsy" })
        .trim()
        .customSanitizer(compactPhone)
        .matches(INDIAN_MOBILE)
        .withMessage(PHONE_MESSAGE),

    body("quantity")
        .optional({ values: "falsy" })
        .isInt({ min: 1, max: 100000 })
        .withMessage("Quantity must be between 1 and 100000")
        .bail()
        .toInt()
        .custom((value, { req }) => req.body.service !== "bulk-order" || value >= BULK_MIN_QUANTITY)
        .withMessage(`Bulk orders start at ${BULK_MIN_QUANTITY} pieces`),

    body("service")
        .custom((value, { req }) => value !== "bulk-order" || Boolean(req.body.quantity))
        .withMessage("Enter how many pieces you need"),

    body("infill")
        .optional({ values: "falsy" })
        .isInt({ min: 0, max: 100 })
        .withMessage("Infill must be between 0 and 100")
        .toInt(),

    body("layerHeight")
        .optional({ values: "falsy" })
        .isFloat({ min: 0.04, max: 1 })
        .withMessage("Layer height must be between 0.04 and 1 mm")
        .toFloat(),

    body("budgetRupees")
        .optional({ values: "falsy" })
        .isFloat({ min: 0, max: 10000000 })
        .withMessage("Budget must be a positive amount")
        .toFloat(),

    body("estimatePaise")
        .optional({ values: "falsy" })
        .isInt({ min: 0, max: 1000000000 })
        .withMessage("Invalid price estimate")
        .toInt(),

    // Per-file settings from the customise page (JSON text, checked again in the service).
    body("parts")
        .optional({ values: "falsy" })
        .isString()
        .withMessage("Invalid file settings")
        .bail()
        .isLength({ max: 20000 })
        .withMessage("Invalid file settings")
        .bail()
        .isJSON()
        .withMessage("Invalid file settings"),

    body("requiredDate")
        .optional({ values: "falsy" })
        .isISO8601({ strict: true })
        .withMessage("Required date must be a valid date")
        .bail()
        .custom((value) => new Date(value) >= new Date(new Date().toDateString()))
        .withMessage("Required date cannot be in the past")
];

module.exports = { createServiceRequestValidator };
