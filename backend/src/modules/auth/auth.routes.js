const express = require("express");
const rateLimit = require("express-rate-limit");

const authController = require("./auth.controller");

const {
    registerValidationRules,
    loginValidationRules,
    refreshValidationRules,
    forgotPasswordValidationRules,
    resetPasswordValidationRules,
    changePasswordValidationRules
} = require("./auth.validators");

const validateRequest = require("../../middleware/validateRequest");
const authenticate = require("../../middleware/authenticate");

const router = express.Router();

// ==========================================
// AUTH RATE LIMITERS
// Stricter than the global API limiter to slow down
// password guessing and email flooding.
// ==========================================

const limiterMessage = (message) => ({
    success: false,
    message
});

// Failed logins only: successful logins do not count.
const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    skipSuccessfulRequests: true,
    standardHeaders: true,
    legacyHeaders: false,
    message: limiterMessage(
        "Too many failed login attempts. Please try again in 15 minutes."
    )
});

// Registration and password-reset emails.
const accountEmailLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: limiterMessage(
        "Too many requests. Please try again later."
    )
});

// ==========================================
// PUBLIC AUTHENTICATION ROUTES
// ==========================================

// POST /api/v1/auth/register
router.post(
    "/register",
    accountEmailLimiter,
    registerValidationRules,
    validateRequest,
    authController.register
);

// POST /api/v1/auth/login
router.post(
    "/login",
    loginLimiter,
    loginValidationRules,
    validateRequest,
    authController.login
);

// POST /api/v1/auth/refresh
router.post(
    "/refresh",
    refreshValidationRules,
    validateRequest,
    authController.refreshSession
);

// POST /api/v1/auth/forgot-password
router.post(
    "/forgot-password",
    accountEmailLimiter,
    forgotPasswordValidationRules,
    validateRequest,
    authController.forgotPassword
);

// POST /api/v1/auth/reset-password
// Requires the recovery access token from the emailed link (Bearer header).
router.post(
    "/reset-password",
    accountEmailLimiter,
    resetPasswordValidationRules,
    validateRequest,
    authController.resetPassword
);

// ==========================================
// PROTECTED AUTHENTICATION ROUTES
// ==========================================

// POST /api/v1/auth/logout
router.post(
    "/logout",
    authenticate,
    authController.logout
);

// POST /api/v1/auth/change-password
// Wrong current-password attempts count toward the login limiter.
router.post(
    "/change-password",
    loginLimiter,
    authenticate,
    changePasswordValidationRules,
    validateRequest,
    authController.changePassword
);

// GET /api/v1/auth/me
router.get(
    "/me",
    authenticate,
    authController.getCurrentUser
);

module.exports = router;
