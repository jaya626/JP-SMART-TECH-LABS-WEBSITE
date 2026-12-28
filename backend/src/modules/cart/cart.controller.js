const cartService = require("./cart.service");

// GET /api/v1/cart
const getCart = async (req, res, next) => {
    try {
        const cart = await cartService.getCart(
            req.supabase,
            req.user.id
        );

        return res.status(200).json({
            success: true,
            message: "Cart retrieved successfully",
            data: cart
        });
    } catch (error) {
        next(error);
    }
};

// POST /api/v1/cart/items
const addItem = async (req, res, next) => {
    try {
        const item = await cartService.addItem(
            req.supabase,
            req.user.id,
            req.body
        );

        return res.status(201).json({
            success: true,
            message: "Product added to cart successfully",
            data: item
        });
    } catch (error) {
        next(error);
    }
};

// POST /api/v1/cart/items/custom (multipart: the customer's text and files)
const addCustomItem = async (req, res, next) => {
    try {
        const item = await cartService.addCustomItem(
            req.supabase,
            req.user.id,
            req.body,
            req.files || []
        );

        return res.status(201).json({
            success: true,
            message: "Product added to cart successfully",
            data: item
        });
    } catch (error) {
        next(error);
    }
};

// PATCH /api/v1/cart/items/:itemId
const updateItemQuantity = async (req, res, next) => {
    try {
        const quantity = Number(req.body.quantity);

        const item = await cartService.updateItemQuantity(
            req.supabase,
            req.user.id,
            req.params.itemId,
            quantity
        );

        return res.status(200).json({
            success: true,
            message: "Cart quantity updated successfully",
            data: item
        });
    } catch (error) {
        next(error);
    }
};

// DELETE /api/v1/cart/items/:itemId
const removeItem = async (req, res, next) => {
    try {
        const result = await cartService.removeItem(
            req.supabase,
            req.user.id,
            req.params.itemId
        );

        return res.status(200).json({
            success: true,
            message: "Cart item removed successfully",
            data: result
        });
    } catch (error) {
        next(error);
    }
};

// DELETE /api/v1/cart/items
const clearCart = async (req, res, next) => {
    try {
        const result = await cartService.clearCart(
            req.supabase,
            req.user.id
        );

        return res.status(200).json({
            success: true,
            message: "Cart cleared successfully",
            data: result
        });
    } catch (error) {
        next(error);
    }
};

// POST /api/v1/cart/merge (guest cart after sign-in)
const mergeItems = async (req, res, next) => {
    try {
        const cart = await cartService.mergeItems(req.supabase, req.user.id, req.body.items);

        return res.status(200).json({
            success: true,
            message: "Cart merged successfully",
            data: cart
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    getCart,
    addItem,
    addCustomItem,
    mergeItems,
    updateItemQuantity,
    removeItem,
    clearCart
};
