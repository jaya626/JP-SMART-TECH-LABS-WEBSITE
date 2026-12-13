const express = require("express");
const router = express.Router();

const authenticate = require("../../middleware/authenticate");
const authorize = require("../../middleware/authorize");

const accountController = require("./account.controller");
const {
    updateProfileValidator,
    addressIdValidator,
    createAddressValidator,
    updateAddressValidator,
    cancelOrderValidator,
    orderIdValidator
} = require("./account.validators");

// All account routes require an authenticated customer.
router.use(authenticate, authorize("customer"));

// Profile
router.get("/profile", accountController.getProfile);
router.patch("/profile", updateProfileValidator, accountController.updateProfile);

// Addresses
router.get("/addresses", accountController.listAddresses);
router.post("/addresses", createAddressValidator, accountController.createAddress);
router.patch(
    "/addresses/:addressId/default",
    addressIdValidator,
    accountController.setDefaultAddress
);
router.patch(
    "/addresses/:addressId",
    updateAddressValidator,
    accountController.updateAddress
);
router.delete(
    "/addresses/:addressId",
    addressIdValidator,
    accountController.deleteAddress
);

// Orders
router.get("/orders", accountController.listOrders);
router.get("/orders/:orderId/invoice", orderIdValidator, accountController.getInvoice);
router.post(
    "/orders/:orderId/cancel",
    cancelOrderValidator,
    accountController.cancelOrder
);

module.exports = router;
