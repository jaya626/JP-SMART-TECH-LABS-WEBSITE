const { body, param } = require("express-validator");

const validateRequest = require("../../middleware/validateRequest");

const addWishlistItemValidator = [
    body("productId")
        .isUUID()
        .withMessage("A valid product ID is required"),

    validateRequest
];

const wishlistProductIdValidator = [
    param("productId")
        .isUUID()
        .withMessage("Invalid product ID"),

    validateRequest
];

module.exports = {
    addWishlistItemValidator,
    wishlistProductIdValidator
};
