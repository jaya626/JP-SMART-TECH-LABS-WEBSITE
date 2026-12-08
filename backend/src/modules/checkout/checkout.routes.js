const express = require("express");
const router = express.Router();

const authenticate = require("../../middleware/authenticate");
const authorize = require("../../middleware/authorize");

const checkoutController = require("./checkout.controller");
const {
    quoteValidator,
    placeOrderValidator,
    verifyPaymentValidator,
    orderIdValidator
} = require("./checkout.validators");

// Checkout is for signed-in customers only.
router.use(authenticate, authorize("customer"));

router.post("/quote", quoteValidator, checkoutController.getQuote);
router.post("/orders", placeOrderValidator, checkoutController.placeOrder);
router.post("/orders/:orderId/payment/verify", verifyPaymentValidator, checkoutController.verifyPayment);
router.post("/orders/:orderId/payment/cancel", orderIdValidator, checkoutController.cancelPayment);

module.exports = router;
