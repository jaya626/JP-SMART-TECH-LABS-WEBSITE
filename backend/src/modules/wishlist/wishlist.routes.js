const express = require("express");
const router = express.Router();

const wishlistController = require("./wishlist.controller");
const authenticate = require("../../middleware/authenticate");
const authorize = require("../../middleware/authorize");

// All wishlist routes require an authenticated customer
router.use(authenticate, authorize("customer"));

// GET /api/v1/wishlist
router.get("/", wishlistController.getWishlist);

// POST /api/v1/wishlist/items
router.post("/items", wishlistController.addItem);

// DELETE /api/v1/wishlist/items/:productId
router.delete("/items/:productId", wishlistController.removeItem);

// DELETE /api/v1/wishlist/items
router.delete("/items", wishlistController.clearWishlist);

module.exports = router;
