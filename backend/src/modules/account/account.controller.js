const accountService = require("./account.service");
const notifications = require("../../services/customerNotifications");
const { getCustomerInvoice } = require("../../services/invoice.service");

const respond = (res, status, message, data) =>
    res.status(status).json({ success: true, message, data });

// Wraps a handler so errors reach the central error handler.
const handle = (fn) => async (req, res, next) => {
    try {
        await fn(req, res);
    } catch (error) {
        next(error);
    }
};

// GET /api/v1/account/profile
const getProfile = handle(async (req, res) => {
    const profile = await accountService.getProfile(req.user.id);
    respond(res, 200, "Profile retrieved successfully", profile);
});

// PATCH /api/v1/account/profile
const updateProfile = handle(async (req, res) => {
    const profile = await accountService.updateProfile(req.user.id, req.body);
    respond(res, 200, "Profile updated successfully", profile);
});

// GET /api/v1/account/addresses
const listAddresses = handle(async (req, res) => {
    const addresses = await accountService.listAddresses(req.supabase, req.user.id);
    respond(res, 200, "Addresses retrieved successfully", addresses);
});

// POST /api/v1/account/addresses
const createAddress = handle(async (req, res) => {
    const address = await accountService.createAddress(
        req.supabase,
        req.user.id,
        req.body
    );
    respond(res, 201, "Address saved successfully", address);
});

// PATCH /api/v1/account/addresses/:addressId
const updateAddress = handle(async (req, res) => {
    const address = await accountService.updateAddress(
        req.supabase,
        req.user.id,
        req.params.addressId,
        req.body
    );
    respond(res, 200, "Address updated successfully", address);
});

// PATCH /api/v1/account/addresses/:addressId/default
const setDefaultAddress = handle(async (req, res) => {
    const result = await accountService.setDefaultAddress(
        req.supabase,
        req.user.id,
        req.params.addressId
    );
    respond(res, 200, "Default address updated", result);
});

// DELETE /api/v1/account/addresses/:addressId
const deleteAddress = handle(async (req, res) => {
    const result = await accountService.deleteAddress(
        req.supabase,
        req.user.id,
        req.params.addressId
    );
    respond(res, 200, "Address deleted successfully", result);
});

// GET /api/v1/account/orders
const listOrders = handle(async (req, res) => {
    const orders = await accountService.listOrders(req.supabase, req.user.id);
    respond(res, 200, "Orders retrieved successfully", orders);
});

// POST /api/v1/account/orders/:orderId/cancel
// GET /api/v1/account/orders/:orderId/invoice
const getInvoice = handle(async (req, res) => {
    const invoice = await getCustomerInvoice(req.supabase, req.user.id, req.params.orderId);
    respond(res, 200, "Invoice ready", invoice);
});

const cancelOrder = handle(async (req, res) => {
    const order = await accountService.cancelOrder(req.supabase, req.user.id, req.params.orderId, req.body.reason);
    respond(res, 200, "Your order has been cancelled", order);
});

// GET /api/v1/account/notifications
const listNotifications = handle(async (req, res) => {
    respond(res, 200, "Notifications loaded", await notifications.listNotifications(req.supabase, req.user.id));
});

// POST /api/v1/account/notifications/read (one id, or all)
const readNotifications = handle(async (req, res) => {
    respond(res, 200, "Notifications updated", await notifications.markRead(req.supabase, req.user.id, req.body?.id));
});

// GET /api/v1/account/notification-preferences
const getPreferences = handle(async (req, res) => {
    respond(res, 200, "Choices loaded", await notifications.getPreferences(req.user.id));
});

// PUT /api/v1/account/notification-preferences
const savePreferences = handle(async (req, res) => {
    respond(res, 200, "Choices saved", await notifications.savePreferences(req.user.id, req.body));
});

module.exports = {
    listNotifications,
    readNotifications,
    getPreferences,
    savePreferences,
    cancelOrder,
    getInvoice,
    getProfile,
    updateProfile,
    listAddresses,
    createAddress,
    updateAddress,
    setDefaultAddress,
    deleteAddress,
    listOrders
};
