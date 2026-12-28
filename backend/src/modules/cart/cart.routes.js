const express = require("express");
const rateLimit = require("express-rate-limit");
const router = express.Router();

const authenticate = require("../../middleware/authenticate");
const authorize = require("../../middleware/authorize");

const cartController = require("./cart.controller");
const { parseCustomizationUpload } = require("./customization.files");
const { limitUpload } = require("../../middleware/uploadLimits");
const {
    cartItemIdValidator,
    addCartItemValidator,
    addCustomCartItemValidator,
    updateCartItemValidator,
    mergeCartValidator
} = require("./cart.validators");

// Personalised items carry file uploads: limited per customer.
const customItemLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 40,
    keyGenerator: (req) => req.user.id,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: "Too many uploads. Please try again later." }
});

// All cart routes require an authenticated customer.
router.use(authenticate, authorize("customer"));

// GET /api/v1/cart
router.get("/", cartController.getCart);

// POST /api/v1/cart/items
router.post("/items", addCartItemValidator, cartController.addItem);

// POST /api/v1/cart/items/custom (personalised products, multipart/form-data)
router.post(
    "/items/custom",
    customItemLimiter,
    limitUpload,
    parseCustomizationUpload,
    addCustomCartItemValidator,
    cartController.addCustomItem
);

// POST /api/v1/cart/merge (the guest cart, right after sign-in)
router.post("/merge", mergeCartValidator, cartController.mergeItems);

// PATCH /api/v1/cart/items/:itemId
router.patch("/items/:itemId", updateCartItemValidator, cartController.updateItemQuantity);

// DELETE /api/v1/cart/items/:itemId
router.delete("/items/:itemId", cartItemIdValidator, cartController.removeItem);

// DELETE /api/v1/cart/items
router.delete("/items", cartController.clearCart);

module.exports = router;
