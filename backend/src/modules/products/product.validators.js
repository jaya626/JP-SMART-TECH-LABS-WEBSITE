
const { body, param, query, validationResult } = require("express-validator");
const { isUUID } = require("validator");

const ApiError = require("../../utils/ApiError");

// ==========================================
// HANDLE VALIDATION RESULTS
// ==========================================

const validateRequest = (req, res, next) => {
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
        return next(
            new ApiError(
                400,
                "Validation failed",
                errors.array().map((error) => ({
                    field: error.path,
                    message: error.msg
                }))
            )
        );
    }

    next();
};

// ==========================================
// HELPER: UUID VALIDATION
// ==========================================

const validateUUID = (value) => isUUID(value);

// ==========================================
// PRODUCT STATUSES
// ==========================================

const PRODUCT_STATUSES = ["draft", "active", "archived"];

// ==========================================
// PRODUCT LIST SORT OPTIONS
// ==========================================

const PRODUCT_SORT_OPTIONS = ["newest", "price_asc", "price_desc", "name_asc"];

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

    body("sku")
        .optional()
        .trim()
        .isLength({ min: 2, max: 100 })
        .withMessage("SKU must be between 2 and 100 characters"),

    body("shortDescription")
        .optional({ nullable: true })
        .trim()
        .isLength({ max: 255 })
        .withMessage("Short description cannot exceed 255 characters"),

    body("description")
        .optional({ nullable: true })
        .isString()
        .withMessage("Description must be text"),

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
        .withMessage("Invalid SKU"),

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

// ==========================================
// PRODUCT LIST FILTER VALIDATION
// ==========================================

const listProductsValidator = [
    query("page")
        .optional()
        .isInt({ min: 1 })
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
        .isInt({ min: 0 })
        .withMessage("Minimum price must be non-negative"),

    query("maxPrice")
        .optional()
        .isInt({ min: 0 })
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
    listProductsValidator
};
