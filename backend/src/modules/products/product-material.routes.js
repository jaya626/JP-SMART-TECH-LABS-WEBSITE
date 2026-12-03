
const express = require("express");
const router = express.Router();

const authenticate = require("../../middleware/authenticate");
const authorize = require("../../middleware/authorize");

const productMaterialController = require("./product-material.controller");

const {
    productIdValidator,
    materialParamsValidator,
    assignMaterialValidator,
    updateMaterialPriceValidator
} = require("./product-material.validators");

// ==========================================
// PUBLIC ROUTES
// ==========================================

// GET /api/v1/products/materials
router.get(
    "/materials",
    productMaterialController.getAllMaterials
);

// GET /api/v1/products/:id/materials
router.get(
    "/:id/materials",
    productIdValidator,
    productMaterialController.getProductMaterials
);

// ==========================================
// PROTECTED ROUTES
// ==========================================

// POST /api/v1/products/:id/materials
router.post(
    "/:id/materials",
    authenticate,
    authorize("seller", "admin"),
    assignMaterialValidator,
    productMaterialController.assignMaterial
);

// PATCH /api/v1/products/:id/materials/:materialId
router.patch(
    "/:id/materials/:materialId",
    authenticate,
    authorize("seller", "admin"),
    updateMaterialPriceValidator,
    productMaterialController.updateMaterialPrice
);

// DELETE /api/v1/products/:id/materials/:materialId
router.delete(
    "/:id/materials/:materialId",
    authenticate,
    authorize("seller", "admin"),
    materialParamsValidator,
    productMaterialController.removeMaterial
);

module.exports = router;
