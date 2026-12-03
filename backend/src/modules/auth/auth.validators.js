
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

    body("phone")
        .isString()
        .withMessage("Phone number must be a string")
        .bail()
        .trim()
        .matches(/^\+?[1-9]\d{7,14}$/)
        .withMessage("Please provide a valid phone number"),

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
// CUSTOMER / SELLER LOGIN VALIDATION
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
        .withMessage("Password is required"),

    body("accountType")
        .isIn(["customer", "seller"])
        .withMessage("Account type must be customer or seller")
];

module.exports = {
    registerValidationRules,
    loginValidationRules
};
