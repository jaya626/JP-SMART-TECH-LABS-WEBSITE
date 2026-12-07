const accountService = require("./account.service");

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

module.exports = {
    getProfile,
    updateProfile,
    listAddresses,
    createAddress,
    updateAddress,
    setDefaultAddress,
    deleteAddress,
    listOrders
};
