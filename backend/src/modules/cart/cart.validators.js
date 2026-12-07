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

module.exports = {
    cartItemIdValidator,
    addCartItemValidator,
    updateCartItemValidator
};
