const express = require("express");
const router = express.Router();

const authenticate = require("../../middleware/authenticate");
const authorize = require("../../middleware/authorize");

const cartController = require("./cart.controller");
const {
    cartItemIdValidator,
    addCartItemValidator,
    updateCartItemValidator,
    mergeCartValidator
} = require("./cart.validators");

// All cart routes require an authenticated customer.
router.use(authenticate, authorize("customer"));

// GET /api/v1/cart
router.get("/", cartController.getCart);

// POST /api/v1/cart/items
router.post("/items", addCartItemValidator, cartController.addItem);

// POST /api/v1/cart/merge (the guest cart, right after sign-in)
router.post("/merge", mergeCartValidator, cartController.mergeItems);

// PATCH /api/v1/cart/items/:itemId
router.patch("/items/:itemId", updateCartItemValidator, cartController.updateItemQuantity);

// DELETE /api/v1/cart/items/:itemId
router.delete("/items/:itemId", cartItemIdValidator, cartController.removeItem);

// DELETE /api/v1/cart/items
router.delete("/items", cartController.clearCart);

module.exports = router;
