
const { body } = require("express-validator");

// ==========================================
// CUSTOMER REGISTRATION VALIDATION
// ==========================================

const registerValidationRules = [
    body("fullName")
        .isString()
        .withMessage("Full name must be a string")
        .bail()
        .trim()
        .isLength({ min: 2, max: 80 })
        .withMessage("Full name must contain 2 to 80 characters"),

    body("email")
        .isString()
        .withMessage("Email must be a string")
        .bail()
        .trim()
        .isEmail()
        .withMessage("Please provide a valid email address")
        .normalizeEmail(),

    body("password")
        .isString()
        .withMessage("Password must be a string")
        .bail()
        .isLength({ min: 8, max: 128 })
        .withMessage("Password must contain 8 to 128 characters"),

    body("confirmPassword")
        .isString()
        .withMessage("Confirm password must be a string")
        .bail()
        .custom((value, { req }) => value === req.body.password)
        .withMessage("Passwords do not match")
];

// ==========================================
// CUSTOMER LOGIN VALIDATION
// ==========================================

const loginValidationRules = [
    body("email")
        .isString()
        .withMessage("Email must be a string")
        .bail()
        .trim()
        .isEmail()
        .withMessage("Please provide a valid email address")
        .normalizeEmail(),

    body("password")
        .isString()
        .withMessage("Password must be a string")
        .bail()
        .notEmpty()
        .withMessage("Password is required")
];

// ==========================================
// EXPORT VALIDATION RULES
// ==========================================

module.exports = {
    registerValidationRules,
    loginValidationRules
};
