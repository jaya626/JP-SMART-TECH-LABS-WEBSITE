const wishlistService = require("./wishlist.service");

// ==========================================
// GET CUSTOMER WISHLIST
// ==========================================

const getWishlist = async (req, res, next) => {
    try {
        const wishlist = await wishlistService.getWishlist(
            req.supabase,
            req.user.id
        );

        res.status(200).json({
            success: true,
            message: "Wishlist retrieved successfully",
            data: wishlist
        });
    } catch (error) {
        next(error);
    }
};

// ==========================================
// ADD PRODUCT TO WISHLIST
// ==========================================

const addItem = async (req, res, next) => {
    try {
        const item = await wishlistService.addItem(
            req.supabase,
            req.user.id,
            req.body.productId
        );

        res.status(201).json({
            success: true,
            message: "Product added to wishlist successfully",
            data: item
        });
    } catch (error) {
        next(error);
    }
};

// ==========================================
// REMOVE PRODUCT FROM WISHLIST
// ==========================================

const removeItem = async (req, res, next) => {
    try {
        const item = await wishlistService.removeItem(
            req.supabase,
            req.user.id,
            req.params.productId
        );

        res.status(200).json({
            success: true,
            message: "Product removed from wishlist successfully",
            data: item
        });
    } catch (error) {
        next(error);
    }
};

// ==========================================
// CLEAR CUSTOMER WISHLIST
// ==========================================

const clearWishlist = async (req, res, next) => {
    try {
        const result = await wishlistService.clearWishlist(
            req.supabase,
            req.user.id
        );

        res.status(200).json({
            success: true,
            message: "Wishlist cleared successfully",
            data: result
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    getWishlist,
    addItem,
    removeItem,
    clearWishlist
};
