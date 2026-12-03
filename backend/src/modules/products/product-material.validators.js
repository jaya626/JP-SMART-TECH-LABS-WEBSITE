
const { body, param, validationResult } = require("express-validator");
const { isUUID } = require("validator");

const ApiError = require("../../utils/ApiError");

// ==========================================
// VALIDATION RESULT HANDLER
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
// UUID HELPER
// ==========================================

const validateUUID = (value) => isUUID(value);

// ==========================================
// PRODUCT ID VALIDATOR
// ==========================================

const productIdValidator = [
    param("id")
        .custom(validateUUID)
        .withMessage("Invalid product ID"),

    validateRequest
];

// ==========================================
// MATERIAL ID VALIDATOR
// ==========================================

const materialParamsValidator = [
    param("id")
        .custom(validateUUID)
        .withMessage("Invalid product ID"),

    param("materialId")
        .custom(validateUUID)
        .withMessage("Invalid material ID"),

    validateRequest
];

// ==========================================
// ASSIGN MATERIAL VALIDATOR
// ==========================================

const assignMaterialValidator = [
    param("id")
        .custom(validateUUID)
        .withMessage("Invalid product ID"),

    body("materialId")
        .notEmpty()
        .withMessage("Material ID is required")
        .custom(validateUUID)
        .withMessage("Invalid material ID"),

    body("additionalPricePaise")
        .optional()
        .isInt({ min: 0 })
        .withMessage("Additional price must be a non-negative integer in paise"),

    validateRequest
];

// ==========================================
// UPDATE MATERIAL PRICE VALIDATOR
// ==========================================

const updateMaterialPriceValidator = [
    param("id")
        .custom(validateUUID)
        .withMessage("Invalid product ID"),

    param("materialId")
        .custom(validateUUID)
        .withMessage("Invalid material ID"),

    body("additionalPricePaise")
        .exists()
        .withMessage("Additional price is required")
        .bail()
        .isInt({ min: 0 })
        .withMessage("Additional price must be a non-negative integer in paise"),

    validateRequest
];

// ==========================================
// EXPORTS
// ==========================================

module.exports = {
    productIdValidator,
    materialParamsValidator,
    assignMaterialValidator,
    updateMaterialPriceValidator,
    validateRequest
};
