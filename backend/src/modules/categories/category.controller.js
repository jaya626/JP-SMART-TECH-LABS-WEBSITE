
const categoryService = require("./category.service");

// ==========================================
// GET ALL ACTIVE CATEGORIES
// GET /api/v1/categories
// ==========================================

const getCategories = async (req, res, next) => {
    try {
        const categories =
            await categoryService.getActiveCategories();

        return res.status(200).json({
            success: true,
            message: "Categories retrieved successfully",
            data: categories
        });
    } catch (error) {
        next(error);
    }
};

// ==========================================
// GET CATEGORY BY ID
// GET /api/v1/categories/:id
// ==========================================

const getCategoryById = async (req, res, next) => {
    try {
        const category =
            await categoryService.getCategoryById(
                req.params.id
            );

        return res.status(200).json({
            success: true,
            message: "Category retrieved successfully",
            data: category
        });
    } catch (error) {
        next(error);
    }
};

// ==========================================
// EXPORTS
// ==========================================

module.exports = {
    getCategories,
    getCategoryById
};
