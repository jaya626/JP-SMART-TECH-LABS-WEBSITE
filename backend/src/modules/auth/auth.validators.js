
const { body } = require("express-validator");

const { INDIAN_MOBILE, PHONE_MESSAGE, compactPhone } = require("../../utils/phone");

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
        .isLength({ max: 254 })
        .withMessage("Email address is too long")
        .bail()
        .isEmail()
        .withMessage("Please provide a valid email address")
        // Lower case only. Dots and "+tag" stay as typed, like Google sign-in
        // keeps them; older accounts are found by their old form in auth.service.
        .toLowerCase();

// Strips spaces, dashes and brackets; a 10-digit Indian mobile
// number gets the +91 country code.
const normalizePhone = (value) => {
    const compact = compactPhone(String(value));
    return /^[6-9]\d{9}$/.test(compact) ? `+91${compact}` : compact;
};

// ==========================================
// CUSTOMER REGISTRATION VALIDATION
// ==========================================

// Cloudflare Turnstile token (checked in the controller when configured)
const captchaTokenRule = () =>
    body("captchaToken")
        .optional({ values: "falsy" })
        .isString()
        .withMessage("Invalid security verification token")
        .bail()
        .isLength({ max: 4096 })
        .withMessage("Invalid security verification token");

const registerValidationRules = [
    body("fullName")
        .isString()
        .withMessage("Full name must be a string")
        .bail()
        .trim()
        .customSanitizer((value) => value.replace(/\s+/g, " "))
        .isLength({ min: 2, max: 80 })
        .withMessage("Full name must contain 2 to 80 characters")
        .bail()
        .matches(/^\p{L}[\p{L}\p{M} .'-]*$/u)
        .withMessage("Full name can only contain letters, spaces, dots, apostrophes and hyphens"),

    emailRule(),

    body("phone")
        .isString()
        .withMessage("Phone number must be a string")
        .bail()
        .trim()
        .customSanitizer(normalizePhone)
        .matches(INDIAN_MOBILE)
        .withMessage(PHONE_MESSAGE),

    newPasswordRule(),

    confirmPasswordRule(),

    captchaTokenRule()
];

// ==========================================
// EMAIL VERIFICATION
// ==========================================

const verifyEmailValidationRules = [
    body("token")
        .isString()
        .withMessage("Verification token is required")
        .bail()
        .trim()
        .matches(/^[A-Za-z0-9_-]{16,256}$/)
        .withMessage("This verification link is invalid"),

    body("type")
        .optional()
        .isIn(["signup"])
        .withMessage("This verification link is invalid")
];

const resendVerificationValidationRules = [
    emailRule(),

    body("password")
        .isString()
        .withMessage("Password is required")
        .bail()
        .isLength({ min: 1, max: 128 })
        .withMessage("Password is required")
];

// ==========================================
// GOOGLE SIGN-IN
// ==========================================

const accountTypeRule = () =>
    body("accountType")
        .optional()
        .isIn(["customer", "seller"])
        .withMessage("Account type must be customer or seller");

const googleStartValidationRules = [accountTypeRule()];

const googleCallbackValidationRules = [
    body("code")
        .isString()
        .withMessage("Google sign-in code is missing")
        .bail()
        // Google's own codes contain a "/".
        .matches(/^[A-Za-z0-9._~/-]{8,512}$/)
        .withMessage("Google sign-in code is invalid"),

    body("codeVerifier")
        .isString()
        .withMessage("Google sign-in session is missing")
        .bail()
        .matches(/^[A-Za-z0-9._~-]{43,128}$/)
        .withMessage("Google sign-in session is invalid"),

    accountTypeRule()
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

    captchaTokenRule()
];

// ==========================================
// REFRESH SESSION VALIDATION
// ==========================================

// The refresh token normally comes in the HttpOnly cookie; the body field
// is optional (pages that signed in before the cookie change).
const refreshValidationRules = [
    body("refreshToken")
        .optional()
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
    // Token from the emailed link; otherwise a recovery Bearer token is used.
    body("token")
        .optional({ values: "falsy" })
        .isString()
        .withMessage("This password reset link is invalid")
        .bail()
        .matches(/^[A-Za-z0-9_-]{16,256}$/)
        .withMessage("This password reset link is invalid"),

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
    googleStartValidationRules,
    googleCallbackValidationRules,
    changePasswordValidationRules,
    verifyEmailValidationRules,
    resendVerificationValidationRules,
    normalizePhone,
    registerValidationRules,
    loginValidationRules,
    refreshValidationRules,
    forgotPasswordValidationRules,
    resetPasswordValidationRules
};
