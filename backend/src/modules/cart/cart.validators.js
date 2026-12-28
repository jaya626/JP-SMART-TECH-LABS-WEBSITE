const { body, param } = require("express-validator");

const validateRequest = require("../../middleware/validateRequest");

// Rejects malformed IDs with a 400 before they reach the database
// (Postgres would otherwise fail with a 500 on an invalid UUID).

const cartItemIdValidator = [
    param("itemId")
        .isUUID()
        .withMessage("Invalid cart item ID"),

    validateRequest
];

const addCartItemValidator = [
    body("productId")
        .isUUID()
        .withMessage("A valid product ID is required"),

    body("materialId")
        .optional({ values: "null" })
        .isUUID()
        .withMessage("Invalid material ID"),

    body("quantity")
        .optional()
        .isInt({ min: 1, max: 99 })
        .withMessage("Quantity must be between 1 and 99")
        .toInt(),

    body("customization")
        .optional()
        .custom((value) => value !== null && typeof value === "object" && !Array.isArray(value))
        .withMessage("Customization must be a valid object"),

    validateRequest
];

// Multipart form: every value arrives as text. "texts" is JSON:
// { "<field id>": "<the customer's text>" }.
const addCustomCartItemValidator = [
    body("productId")
        .isUUID()
        .withMessage("A valid product ID is required"),

    body("materialId")
        .optional({ values: "falsy" })
        .isUUID()
        .withMessage("Invalid material ID"),

    // Left out or empty: no material.
    body("materialId")
        .customSanitizer((value) => value || null),

    body("quantity")
        .default(1)
        .isInt({ min: 1, max: 99 })
        .withMessage("Quantity must be between 1 and 99")
        .toInt(),

    body("texts")
        .default("{}")
        .customSanitizer((value) => {
            try {
                return JSON.parse(value);
            } catch {
                return null;
            }
        })
        .custom((value) => value !== null && typeof value === "object" && !Array.isArray(value))
        .withMessage("Your details could not be read. Please try again."),

    validateRequest
];

const updateCartItemValidator = [
    param("itemId")
        .isUUID()
        .withMessage("Invalid cart item ID"),

    body("quantity")
        .isInt({ min: 1, max: 99 })
        .withMessage("Quantity must be between 1 and 99")
        .toInt(),

    validateRequest
];

const mergeCartValidator = [
    body("items")
        .isArray({ min: 1, max: 50 })
        .withMessage("Send between 1 and 50 cart items"),

    body("items.*.productId")
        .isUUID()
        .withMessage("A valid product ID is required"),

    body("items.*.materialId")
        .optional({ values: "null" })
        .isUUID()
        .withMessage("Invalid material ID"),

    body("items.*.quantity")
        .isInt({ min: 1, max: 99 })
        .withMessage("Quantity must be between 1 and 99")
        .toInt(),

    body("items.*.customization")
        .optional()
        .custom((value) => value !== null && typeof value === "object" && !Array.isArray(value))
        .withMessage("Customization must be a valid object"),

    validateRequest
];

module.exports = {
    mergeCartValidator,
    cartItemIdValidator,
    addCartItemValidator,
    addCustomCartItemValidator,
    updateCartItemValidator
};
