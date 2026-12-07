
const { body } = require("express-validator");

// ==========================================
// SHARED RULES
// ==========================================

// Must match the requirements shown on the registration page.
const newPasswordRule = (field = "password") =>
    body(field)
        .isString()
        .withMessage("Password must be a string")
        .bail()
        .isLength({ min: 8, max: 128 })
        .withMessage("Password must contain 8 to 128 characters")
        .bail()
        .matches(/[A-Z]/)
        .withMessage("Password must contain at least one uppercase letter")
        .bail()
        .matches(/[0-9]/)
        .withMessage("Password must contain at least one number");

const confirmPasswordRule = (passwordField = "password") =>
    body("confirmPassword")
        .isString()
        .withMessage("Confirm password must be a string")
        .bail()
        .custom((value, { req }) => value === req.body[passwordField])
        .withMessage("Passwords do not match");

const emailRule = () =>
    body("email")
        .isString()
        .withMessage("Email must be a string")
        .bail()
        .trim()
        .isEmail()
        .withMessage("Please provide a valid email address")
        .normalizeEmail();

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

    emailRule(),

    body("phone")
        .isString()
        .withMessage("Phone number must be a string")
        .bail()
        .trim()
        .matches(/^\+?[1-9]\d{7,14}$/)
        .withMessage("Please provide a valid phone number"),

    newPasswordRule(),

    confirmPasswordRule()
];

// ==========================================
// CUSTOMER / SELLER LOGIN VALIDATION
// ==========================================

const loginValidationRules = [
    emailRule(),

    body("password")
        .isString()
        .withMessage("Password must be a string")
        .bail()
        .notEmpty()
        .withMessage("Password is required"),

    body("accountType")
        .isIn(["customer", "seller"])
        .withMessage("Account type must be customer or seller"),

    body("captchaToken")
        .optional({ values: "falsy" })
        .isString()
        .withMessage("Invalid security verification token")
        .bail()
        .isLength({ max: 4096 })
        .withMessage("Invalid security verification token")
];

// ==========================================
// REFRESH SESSION VALIDATION
// ==========================================

const refreshValidationRules = [
    body("refreshToken")
        .isString()
        .withMessage("Refresh token is required")
        .bail()
        .notEmpty()
        .withMessage("Refresh token is required")
        .isLength({ max: 4096 })
        .withMessage("Invalid refresh token")
];

// ==========================================
// FORGOT / RESET PASSWORD VALIDATION
// ==========================================

const forgotPasswordValidationRules = [emailRule()];

const resetPasswordValidationRules = [
    newPasswordRule(),
    confirmPasswordRule()
];

// ==========================================
// CHANGE PASSWORD (signed in)
// ==========================================

const changePasswordValidationRules = [
    body("currentPassword")
        .isString()
        .withMessage("Current password is required")
        .bail()
        .isLength({ min: 1, max: 128 })
        .withMessage("Current password is required"),

    newPasswordRule("newPassword"),

    body("newPassword")
        .custom((value, { req }) => value !== req.body.currentPassword)
        .withMessage("New password must be different from your current password"),

    confirmPasswordRule("newPassword")
];

module.exports = {
    changePasswordValidationRules,
    registerValidationRules,
    loginValidationRules,
    refreshValidationRules,
    forgotPasswordValidationRules,
    resetPasswordValidationRules
};
