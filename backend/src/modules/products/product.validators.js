
const { body, param, query } = require("express-validator");
const { isUUID } = require("validator");

const ApiError = require("../../utils/ApiError");
const { cleanFields } = require("./product-customization");

// ==========================================
// HANDLE VALIDATION RESULTS
// ==========================================

// Shared handler: every route returns validation errors in the same
// format ({ message, errors: [{ field, message }] }).
const validateRequest = require("../../middleware/validateRequest");

// ==========================================
// HELPER: UUID VALIDATION
// ==========================================

const validateUUID = (value) => isUUID(value);

// ==========================================
// PRODUCT STATUSES
// ==========================================

// Largest price a filter may name (Rs. 100 crore).
const MAX_PRICE_PAISE = 100000000000;

const PRODUCT_STATUSES = ["draft", "active", "archived"];

// ==========================================
// PRODUCT LIST SORT OPTIONS
// ==========================================

const PRODUCT_SORT_OPTIONS = ["newest", "oldest", "price_asc", "price_desc", "name_asc", "name_desc"];

// ==========================================
// SELLER DETAIL FIELDS (create and update)
// Colour, specifications, warranty and unit cost.
// ==========================================

const productDetailRules = () => [
    // What the customer must provide for a personalised product.
    body("customizationFields")
        .optional()
        .custom((fields, { req }) => {
            const cleaned = cleanFields(fields);
            if (cleaned.length === 0 && [true, "true"].includes(req.body.isCustomizable)) {
                throw new Error("Add at least one detail the customer must provide, or turn customisation off");
            }
            return true;
        })
        .bail()
        .customSanitizer((fields) => cleanFields(fields)),

    body("shortDescription")
        .optional({ nullable: true })
        .isString()
        .withMessage("Short description must be text")
        .bail()
        .trim()
        .isLength({ max: 255 })
        .withMessage("Short description cannot exceed 255 characters"),

    body("description")
        .optional({ nullable: true })
        .isString()
        .withMessage("Description must be text")
        .bail()
        .isLength({ max: 10000 })
        .withMessage("Description cannot exceed 10000 characters"),

    body("color")
        .optional({ nullable: true })
        .isString()
        .withMessage("Colour must be text")
        .bail()
        .trim()
        .isLength({ max: 50 })
        .withMessage("Colour cannot exceed 50 characters"),

    body("costPricePaise")
        .optional({ nullable: true })
        .isInt({ min: 0 })
        .withMessage("Cost price must be a non-negative integer in paise"),

    body("specifications")
        .optional()
        .isArray({ max: 30 })
        .withMessage("Specifications must be a list of up to 30 items")
        .bail()
        .custom((items) =>
            items.every(
                (item) =>
                    item &&
                    typeof item.label === "string" &&
                    typeof item.value === "string" &&
                    item.label.trim().length > 0 &&
                    item.label.trim().length <= 80 &&
                    item.value.trim().length > 0 &&
                    item.value.trim().length <= 300
            )
        )
        .withMessage("Each specification needs a name (up to 80 characters) and a value (up to 300 characters)")
        .customSanitizer((items) =>
            items.map((item) => ({
                label: item.label.trim(),
                value: item.value.trim()
            }))
        ),

    body("warranty")
        .optional()
        .isObject()
        .withMessage("Warranty must be an object")
        .bail()
        .custom((warranty) =>
            ["duration", "coverage", "terms"].every(
                (key) =>
                    warranty[key] === undefined ||
                    warranty[key] === null ||
                    (typeof warranty[key] === "string" &&
                        warranty[key].length <= (key === "terms" ? 2000 : 120))
            )
        )
        .withMessage("Warranty duration/coverage must be up to 120 characters and terms up to 2000")
        .customSanitizer((warranty) => ({
            duration: (warranty.duration || "").trim(),
            coverage: (warranty.coverage || "").trim(),
            terms: (warranty.terms || "").trim()
        })),

    body("materialIds")
        .optional()
        .isArray({ max: 20 })
        .withMessage("Material IDs must be a list")
        .bail()
        .custom((ids) => ids.every((id) => typeof id === "string" && validateUUID(id)))
        .withMessage("Invalid material ID")
];

// ==========================================
// CREATE PRODUCT VALIDATION
// ==========================================

const createProductValidator = [
    body("name")
        .trim()
        .notEmpty()
        .withMessage("Product name is required")
        .isLength({ min: 2, max: 150 })
        .withMessage("Product name must be between 2 and 150 characters"),

    body("categoryId")
        .notEmpty()
        .withMessage("Category ID is required")
        .custom(validateUUID)
        .withMessage("Invalid category ID"),

    body("slug")
        .optional()
        .trim()
        .isLength({ min: 2, max: 180 })
        .withMessage("Slug must be between 2 and 180 characters")
        .matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
        .withMessage("Slug must contain lowercase letters, numbers and hyphens"),

    body("basePricePaise")
        .notEmpty()
        .withMessage("Base price is required")
        .isInt({ min: 1 })
        .withMessage("Base price must be a positive integer in paise"),

    body("salePricePaise")
        .optional({ nullable: true })
        .isInt({ min: 1 })
        .withMessage("Sale price must be a positive integer in paise")
        .custom((value, { req }) => {
            if (
                value !== undefined &&
                value !== null &&
                Number(value) >= Number(req.body.basePricePaise)
            ) {
                throw new Error("Sale price must be less than base price");
            }

            return true;
        }),

    body("status")
        .optional()
        .isIn(PRODUCT_STATUSES)
        .withMessage("Invalid product status"),

    body("isFeatured")
        .optional()
        .isBoolean()
        .withMessage("isFeatured must be boolean"),

    body("isCustomizable")
        .optional()
        .isBoolean()
        .withMessage("isCustomizable must be boolean"),

    body("weightGrams")
        .optional({ nullable: true })
        .isInt({ min: 1 })
        .withMessage("Weight must be a positive integer in grams"),

    ...["lengthMm", "widthMm", "heightMm"].map((field) =>
        body(field)
            .optional({ nullable: true })
            .isFloat({ min: 0.01 })
            .withMessage(`${field} must be greater than zero`)
    ),

    body("seoTitle")
        .optional({ nullable: true })
        .trim()
        .isLength({ max: 255 })
        .withMessage("SEO title cannot exceed 255 characters"),

    body("seoDescription")
        .optional({ nullable: true })
        .trim()
        .isLength({ max: 500 })
        .withMessage("SEO description cannot exceed 500 characters"),

    ...productDetailRules(),

    validateRequest
];

// ==========================================
// UPDATE PRODUCT VALIDATION
// ==========================================

const updateProductValidator = [
    param("id")
        .custom(validateUUID)
        .withMessage("Invalid product ID"),

    body("name")
        .optional()
        .trim()
        .isLength({ min: 2, max: 150 })
        .withMessage("Product name must be between 2 and 150 characters"),

    body("categoryId")
        .optional()
        .custom(validateUUID)
        .withMessage("Invalid category ID"),

    body("slug")
        .optional()
        .trim()
        .matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
        .withMessage("Invalid product slug"),

    body("sku")
        .optional()
        .trim()
        .isLength({ min: 2, max: 100 })
        .withMessage("Invalid Product ID"),

    body("basePricePaise")
        .optional()
        .isInt({ min: 1 })
        .withMessage("Base price must be a positive integer in paise"),

    body("salePricePaise")
        .optional({ nullable: true })
        .isInt({ min: 1 })
        .withMessage("Sale price must be a positive integer in paise"),

    body("status")
        .optional()
        .isIn(PRODUCT_STATUSES)
        .withMessage("Invalid product status"),

    body("isFeatured")
        .optional()
        .isBoolean()
        .withMessage("isFeatured must be boolean"),

    body("isCustomizable")
        .optional()
        .isBoolean()
        .withMessage("isCustomizable must be boolean"),

    body("weightGrams")
        .optional({ nullable: true })
        .isInt({ min: 1 })
        .withMessage("Weight must be a positive integer in grams"),

    ...["lengthMm", "widthMm", "heightMm"].map((field) =>
        body(field)
            .optional({ nullable: true })
            .isFloat({ min: 0.01 })
            .withMessage(`${field} must be greater than zero`)
    ),

    body("seoTitle")
        .optional({ nullable: true })
        .trim()
        .isLength({ max: 255 })
        .withMessage("SEO title cannot exceed 255 characters"),

    body("seoDescription")
        .optional({ nullable: true })
        .trim()
        .isLength({ max: 500 })
        .withMessage("SEO description cannot exceed 500 characters"),

    ...productDetailRules(),

    validateRequest
];

// ==========================================
// PRODUCT ID VALIDATION
// ==========================================

const productIdValidator = [
    param("id")
        .custom(validateUUID)
        .withMessage("Invalid product ID"),

    validateRequest
];

const imageIdValidator = [
    param("imageId")
        .custom(validateUUID)
        .withMessage("Invalid image ID"),

    validateRequest
];

// ==========================================
// PRODUCT LIST FILTER VALIDATION
// ==========================================

const listProductsValidator = [
    // ?search=a&search=b arrives as a list; each filter takes one value.
    query(["page", "limit", "search", "categoryId", "materialId", "status", "minPrice", "maxPrice", "featured", "sort"])
        .custom((value) => !Array.isArray(value))
        .withMessage("Send each filter once"),

    query("page")
        .optional()
        .isInt({ min: 1, max: 100000 })
        .withMessage("Page must be a positive integer"),

    query("limit")
        .optional()
        .isInt({ min: 1, max: 100 })
        .withMessage("Limit must be between 1 and 100"),

    query("search")
        .optional()
        .trim()
        .isLength({ max: 100 })
        .withMessage("Search cannot exceed 100 characters"),

    query("categoryId")
        .optional()
        .custom(validateUUID)
        .withMessage("Invalid category ID"),

    query("materialId")
        .optional()
        .custom(validateUUID)
        .withMessage("Invalid material ID"),

    query("status")
        .optional()
        .isIn(PRODUCT_STATUSES)
        .withMessage("Invalid product status"),

    query("minPrice")
        .optional()
        .isInt({ min: 0, max: MAX_PRICE_PAISE })
        .withMessage("Minimum price must be non-negative"),

    query("maxPrice")
        .optional()
        .isInt({ min: 0, max: MAX_PRICE_PAISE })
        .withMessage("Maximum price must be non-negative")
        .bail()
        .custom((value, { req }) => {
            if (
                req.query.minPrice !== undefined &&
                Number(value) < Number(req.query.minPrice)
            ) {
                throw new Error("Maximum price cannot be less than minimum price");
            }

            return true;
        }),

    query("featured")
        .optional()
        .isIn(["true", "false"])
        .withMessage("Featured must be true or false"),

    query("sort")
        .optional()
        .isIn(PRODUCT_SORT_OPTIONS)
        .withMessage(`Sort must be one of: ${PRODUCT_SORT_OPTIONS.join(", ")}`),

    validateRequest
];

// ==========================================
// EXPORTS
// ==========================================

module.exports = {
    PRODUCT_STATUSES,
    PRODUCT_SORT_OPTIONS,
    validateRequest,
    createProductValidator,
    updateProductValidator,
    productIdValidator,
    imageIdValidator,
    listProductsValidator
};
