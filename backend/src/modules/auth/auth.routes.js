
const express = require("express");

const authController = require("./auth.controller");

const {
    registerValidationRules,
    loginValidationRules
} = require("./auth.validators");

const validateRequest = require("../../middleware/validateRequest");
const authenticate = require("../../middleware/authenticate");

const router = express.Router();

// ==========================================
// PUBLIC AUTHENTICATION ROUTES
// ==========================================

// POST /api/v1/auth/register
router.post(
    "/register",
    registerValidationRules,
    validateRequest,
    authController.register
);

// POST /api/v1/auth/login
router.post(
    "/login",
    loginValidationRules,
    validateRequest,
    authController.login
);

// POST /api/v1/auth/refresh
router.post(
    "/refresh",
    authController.refreshSession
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

// GET /api/v1/auth/me
router.get(
    "/me",
    authenticate,
    authController.getCurrentUser
);

module.exports = router;
