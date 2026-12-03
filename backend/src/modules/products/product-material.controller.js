
const productMaterialService = require("./product-material.service");

// ==========================================
// GET ALL MATERIALS
// ==========================================

const getAllMaterials = async (req, res, next) => {
    try {
        const materials = await productMaterialService.getAllMaterials();

        return res.status(200).json({
            success: true,
            message: "Materials retrieved successfully",
            data: materials
        });
    } catch (error) {
        next(error);
    }
};

// ==========================================
// GET PRODUCT MATERIALS
// ==========================================

const getProductMaterials = async (req, res, next) => {
    try {
        const materials = await productMaterialService.getProductMaterials(
            req.params.id
        );

        return res.status(200).json({
            success: true,
            message: "Product materials retrieved successfully",
            data: materials
        });
    } catch (error) {
        next(error);
    }
};

// ==========================================
// ASSIGN MATERIAL
// ==========================================

const assignMaterial = async (req, res, next) => {
    try {
        const {
            materialId,
            additionalPricePaise = 0
        } = req.body;

        const result = await productMaterialService.assignMaterial(
            req.params.id,
            materialId,
            additionalPricePaise
        );

        return res.status(201).json({
            success: true,
            message: "Material assigned to product successfully",
            data: result
        });
    } catch (error) {
        next(error);
    }
};

// ==========================================
// UPDATE MATERIAL PRICE
// ==========================================

const updateMaterialPrice = async (req, res, next) => {
    try {
        const result = await productMaterialService.updateMaterialPrice(
            req.params.id,
            req.params.materialId,
            req.body.additionalPricePaise
        );

        return res.status(200).json({
            success: true,
            message: "Material pricing updated successfully",
            data: result
        });
    } catch (error) {
        next(error);
    }
};

// ==========================================
// REMOVE MATERIAL
// ==========================================

const removeMaterial = async (req, res, next) => {
    try {
        const result = await productMaterialService.removeMaterial(
            req.params.id,
            req.params.materialId
        );

        return res.status(200).json({
            success: true,
            message: "Material removed from product successfully",
            data: result
        });
    } catch (error) {
        next(error);
    }
};

// ==========================================
// EXPORTS
// ==========================================

module.exports = {
    getAllMaterials,
    getProductMaterials,
    assignMaterial,
    updateMaterialPrice,
    removeMaterial
};
