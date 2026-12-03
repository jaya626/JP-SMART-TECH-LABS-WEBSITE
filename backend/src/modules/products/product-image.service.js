
const crypto = require("crypto");
const path = require("path");

const { supabaseAdmin } = require("../../database/supabase");
const ApiError = require("../../utils/ApiError");

const BUCKET_NAME = "product-images";

// ==========================================
// GENERATE UNIQUE FILE NAME
// ==========================================

const generateFileName = (originalName) => {
    const extension = path.extname(originalName).toLowerCase();
    const uniqueId = crypto.randomUUID();

    return `${Date.now()}-${uniqueId}${extension}`;
};

// ==========================================
// UPLOAD PRODUCT IMAGE
// ==========================================

const uploadProductImage = async (productId, file) => {
    if (!productId || !file) {
        throw new ApiError(400, "Product ID and image file are required");
    }

    const fileName = generateFileName(file.originalname);
    const storagePath = `${productId}/${fileName}`;

    const { data, error } = await supabaseAdmin.storage
        .from(BUCKET_NAME)
        .upload(storagePath, file.buffer, {
            contentType: file.mimetype,
            cacheControl: "3600",
            upsert: false
        });

    if (error) {
        console.error("[PRODUCT IMAGE UPLOAD ERROR]:", error);

        throw new ApiError(
            500,
            "Unable to upload product image"
        );
    }

    const { data: publicUrlData } = supabaseAdmin.storage
        .from(BUCKET_NAME)
        .getPublicUrl(data.path);

    return {
        storagePath: data.path,
        imageUrl: publicUrlData.publicUrl,
        fileName
    };
};

// ==========================================
// DELETE PRODUCT IMAGE FROM STORAGE
// ==========================================

const deleteProductImage = async (storagePath) => {
    if (!storagePath) {
        throw new ApiError(400, "Storage path is required");
    }

    const { data, error } = await supabaseAdmin.storage
        .from(BUCKET_NAME)
        .remove([storagePath]);

    if (error) {
        console.error("[PRODUCT IMAGE DELETE ERROR]:", error);

        throw new ApiError(
            500,
            "Unable to delete product image"
        );
    }

    return data;
};

// ==========================================
// EXPORTS
// ==========================================

module.exports = {
    uploadProductImage,
    deleteProductImage,
    generateFileName,
    BUCKET_NAME
};
