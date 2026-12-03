
const express = require("express");

const router = express.Router();

const categoryController = require("./category.controller");

const {
    categoryIdValidator
} = require("./category.validators");

// ==========================================
// PUBLIC CUSTOMER CATEGORY ROUTES
// ==========================================

// GET /api/v1/categories
// Retrieve all active categories

router.get(
    "/",
    categoryController.getCategories
);

// GET /api/v1/categories/:id
// Retrieve one active category

router.get(
    "/:id",
    categoryIdValidator,
    categoryController.getCategoryById
);

module.exports = router;
