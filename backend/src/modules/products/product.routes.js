
const express = require("express");

const router = express.Router();

const productController = require("./product.controller");

const authenticate = require("../../middleware/authenticate");
const authorize = require("../../middleware/authorize");

const {
    createProductValidator,
    updateProductValidator,
    productIdValidator,
    listProductsValidator
} = require("./product.validators");

// ==========================================
// PUBLIC PRODUCT ROUTES
// ==========================================

// GET /api/v1/products
router.get(
    "/",
    listProductsValidator,
    productController.getProducts
);

// GET /api/v1/products/:id
router.get(
    "/:id",
    productIdValidator,
    productController.getProductById
);

// ==========================================
// PROTECTED PRODUCT ROUTES
// SELLER / ADMIN ONLY
// ==========================================

// POST /api/v1/products
router.post(
    "/",
    authenticate,
    authorize("seller", "admin"),
    createProductValidator,
    productController.createProduct
);

// PATCH /api/v1/products/:id
router.patch(
    "/:id",
    authenticate,
    authorize("seller", "admin"),
    updateProductValidator,
    productController.updateProduct
);

// DELETE /api/v1/products/:id
// Soft delete: changes status to archived.
router.delete(
    "/:id",
    authenticate,
    authorize("seller", "admin"),
    productIdValidator,
    productController.archiveProduct
);

module.exports = router;
