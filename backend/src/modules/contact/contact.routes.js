const express = require("express");
const rateLimit = require("express-rate-limit");

const contactController = require("./contact.controller");
const { createContactMessageValidator } = require("./contact.validators");

const router = express.Router();

// Public form: limit submissions per IP to stop flooding.
const contactLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 5,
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
