
const { param, validationResult } = require("express-validator");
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
