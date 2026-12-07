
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
// PUBLIC IMAGE URLS
// getPublicUrl only builds a string; it makes no network request.
// ==========================================

const getPublicImageUrl = (storagePath) => {
    if (!storagePath) {
        return null;
    }

    const { data } = supabaseAdmin.storage
        .from(BUCKET_NAME)
        .getPublicUrl(storagePath);

    return data?.publicUrl || null;
};

// Adds image_url to each image and orders them: primary first, then sort_order.
const withImageUrls = (images) => {
    if (!Array.isArray(images)) {
        return [];
    }

    return images
        .map((image) => ({
            ...image,
            image_url: getPublicImageUrl(image.storage_path)
        }))
        .sort((a, b) => {
            if (a.is_primary !== b.is_primary) {
                return a.is_primary ? -1 : 1;
            }

            return (a.sort_order ?? 0) - (b.sort_order ?? 0);
        });
};

// ==========================================
// EXPORTS
// ==========================================

module.exports = {
    uploadProductImage,
    deleteProductImage,
    generateFileName,
    getPublicImageUrl,
    withImageUrls,
    BUCKET_NAME
};
