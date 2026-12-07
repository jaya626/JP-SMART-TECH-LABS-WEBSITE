const { body } = require("express-validator");

const validateRequest = require("../../middleware/validateRequest");

// Limits match the contact_messages table (migration 021).
const createContactMessageValidator = [
    body("name")
        .isString()
        .withMessage("Name is required")
        .bail()
        .trim()
        .isLength({ min: 2, max: 120 })
        .withMessage("Name must contain 2 to 120 characters"),

    body("email")
        .isString()
        .withMessage("Email is required")
        .bail()
        .trim()
        .toLowerCase()
        .isEmail()
        .withMessage("Please provide a valid email address")
        .isLength({ max: 255 })
        .withMessage("Email is too long"),

    body("phone")
        .optional({ values: "falsy" })
        .isString()
        .bail()
        .trim()
        .customSanitizer((value) => value.replace(/[\s()-]/g, ""))
        .matches(/^\+?[0-9]{7,15}$/)
        .withMessage("Please provide a valid phone number"),

    body("subject")
        .isString()
        .withMessage("Subject is required")
        .bail()
        .trim()
        .isLength({ min: 2, max: 200 })
        .withMessage("Subject must contain 2 to 200 characters"),

    body("message")
        .isString()
        .withMessage("Message is required")
        .bail()
        .trim()
        .isLength({ min: 10, max: 5000 })
        .withMessage("Message must contain 10 to 5000 characters"),

    // Honeypot: hidden from people, filled in by most spam bots.
    body("website")
        .optional({ values: "falsy" })
        .isString(),

    validateRequest
];

module.exports = { createContactMessageValidator };
