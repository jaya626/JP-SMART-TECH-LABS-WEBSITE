
const productService = require("./product.service");

// ==========================================
// CREATE PRODUCT
// ==========================================

const createProduct = async (req, res, next) => {
    try {
        const product = await productService.createProduct(req.body);

        return res.status(201).json({
            success: true,
            message: "Product created successfully",
            data: product
        });
    } catch (error) {
        next(error);
    }
};

// ==========================================
// LIST PRODUCTS
// ==========================================

const getProducts = async (req, res, next) => {
    try {
        // Only seller/admin can request non-public product statuses.
        const isAdmin = ["seller", "admin"].includes(req.user?.role);

        const result = await productService.getProducts(
            req.query,
            isAdmin
        );

        return res.status(200).json({
            success: true,
            message: "Products retrieved successfully",
            data: result.products,
            pagination: result.pagination
        });
    } catch (error) {
        next(error);
    }
};

// ==========================================
// GET PRODUCT DETAILS
// ==========================================

const getProductById = async (req, res, next) => {
    try {
        const isAdmin = ["seller", "admin"].includes(req.user?.role);

        const product = await productService.getProductById(
            req.params.id,
            isAdmin
        );

        return res.status(200).json({
            success: true,
            message: "Product retrieved successfully",
            data: product
        });
    } catch (error) {
        next(error);
    }
};

// ==========================================
// UPDATE PRODUCT
// ==========================================

const updateProduct = async (req, res, next) => {
    try {
        const product = await productService.updateProduct(
            req.params.id,
            req.body
        );

        return res.status(200).json({
            success: true,
            message: "Product updated successfully",
            data: product
        });
    } catch (error) {
        next(error);
    }
};

// ==========================================
// ARCHIVE PRODUCT
// ==========================================

const archiveProduct = async (req, res, next) => {
    try {
        const result = await productService.archiveProduct(
            req.params.id
        );

        return res.status(200).json({
            success: true,
            message: result.message,
            data: {
                id: result.id
            }
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    createProduct,
    getProducts,
    getProductById,
    updateProduct,
    archiveProduct
};
