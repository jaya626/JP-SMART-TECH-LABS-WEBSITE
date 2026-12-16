const express = require("express");
const rateLimit = require("express-rate-limit");
const env = require("../../config/env");

const contactController = require("./contact.controller");
const { createContactMessageValidator } = require("./contact.validators");

const router = express.Router();

// Public form: limit submissions per IP to stop flooding.
const contactLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    // 5 an hour on the live site; more while testing locally.
    limit: env.NODE_ENV === "production" ? 5 : 50,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        message: "Too many messages sent. Please try again later or contact us by phone or WhatsApp."
    }
});

// POST /api/v1/contact
router.post(
    "/",
    contactLimiter,
    createContactMessageValidator,
    contactController.createMessage
);

module.exports = router;
