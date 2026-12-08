const { body, param } = require("express-validator");

const validateRequest = require("../../middleware/validateRequest");

const couponCode = body("couponCode")
    .optional({ values: "falsy" })
    .isString()
    .withMessage("Coupon code must be text")
    .bail()
    .trim()
    .toUpperCase()
    .isLength({ max: 50 })
    .withMessage("Coupon code is too long");

const quoteValidator = [
    body("postalCode")
        .optional({ values: "falsy" })
        .customSanitizer((value) => (typeof value === "string" ? value.replace(/\s/g, "") : value))
        .matches(/^[1-9][0-9]{5}$/)
        .withMessage("Enter a valid 6-digit PIN code"),
    body("city").optional({ values: "falsy" }).isString().trim().isLength({ max: 100 }).withMessage("City is too long"),
    body("state").optional({ values: "falsy" }).isString().trim().isLength({ max: 100 }).withMessage("State is too long"),
    couponCode,
    validateRequest
];

const placeOrderValidator = [
    body("addressId").isUUID().withMessage("Choose a delivery address"),
    body("paymentMethod").isIn(["cod", "online"]).withMessage("Choose Cash on Delivery or online payment"),
    couponCode,
    body("notes")
        .optional({ values: "falsy" })
        .isString()
        .withMessage("Notes must be text")
        .bail()
        .trim()
        .isLength({ max: 500 })
        .withMessage("Notes must be at most 500 characters"),
    validateRequest
];

const orderIdParam = param("orderId").isUUID().withMessage("Invalid order ID");

const verifyPaymentValidator = [
    orderIdParam,
    body("razorpayOrderId").isString().trim().notEmpty().isLength({ max: 100 }).withMessage("Missing Razorpay order ID"),
    body("razorpayPaymentId").isString().trim().notEmpty().isLength({ max: 100 }).withMessage("Missing Razorpay payment ID"),
    body("razorpaySignature").isString().trim().matches(/^[a-f0-9]{64}$/i).withMessage("Invalid payment signature"),
    validateRequest
];

const orderIdValidator = [orderIdParam, validateRequest];

module.exports = {
    quoteValidator,
    placeOrderValidator,
    verifyPaymentValidator,
    orderIdValidator
};
