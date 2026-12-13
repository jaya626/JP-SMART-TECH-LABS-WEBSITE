
const { param } = require("express-validator");
const { isUUID } = require("validator");

const ApiError = require("../../utils/ApiError");

// ==========================================
// HANDLE VALIDATION RESULTS
// ==========================================

// Shared handler: every route returns validation errors in the same
// format ({ message, errors: [{ field, message }] }).
const validateRequest = require("../../middleware/validateRequest");

// ==========================================
// UUID VALIDATION
// ==========================================

const validateUUID = (value) => isUUID(value);

// ==========================================
// CATEGORY ID VALIDATION
// ==========================================

const categoryIdValidator = [
    param("id")
        .custom(validateUUID)
        .withMessage("Invalid category ID"),

    validateRequest
];

// ==========================================
// EXPORTS
// ==========================================

module.exports = {
    validateRequest,
    categoryIdValidator
};
