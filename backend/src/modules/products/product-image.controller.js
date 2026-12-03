
const { supabaseAdmin } = require("../../database/supabase");
const ApiError = require("../../utils/ApiError");

const {
    uploadProductImage,
    deleteProductImage
} = require("./product-image.service");

const BUCKET_NAME = "product-images";

// ==========================================
// UPLOAD PRODUCT IMAGES
// ==========================================

const uploadProductImages = async (req, res, next) => {
    const uploadedStoragePaths = [];

    try {
        const { id: productId } = req.params;
        const files = req.files;

        if (!files || files.length === 0) {
            throw new ApiError(400, "At least one image is required");
        }

        // Check whether the product exists
        const { data: product, error: productError } = await supabaseAdmin
            .from("products")
            .select("id")
            .eq("id", productId)
            .maybeSingle();

        if (productError) {
            throw productError;
        }

        if (!product) {
            throw new ApiError(404, "Product not found");
        }

        // Retrieve existing product images
        const { data: existingImages, error: imagesError } = await supabaseAdmin
            .from("product_images")
            .select("id, is_primary, sort_order")
            .eq("product_id", productId)
            .order("sort_order", { ascending: true });

        if (imagesError) {
            throw imagesError;
        }

        const hasPrimaryImage = existingImages.some(
            (image) => image.is_primary
        );

        const startingOrder = existingImages.length;

        // Upload files to Supabase Storage
        const uploadedImages = [];

        for (let index = 0; index < files.length; index++) {
            const file = files[index];

            const storageResult = await uploadProductImage(productId, file);

            uploadedStoragePaths.push(storageResult.storagePath);

            uploadedImages.push({
                product_id: productId,
                storage_path: storageResult.storagePath,
                alt_text: req.body.altText || file.originalname,
                is_primary: !hasPrimaryImage && index === 0,
                sort_order: startingOrder + index
            });
        }

        // Save image metadata in database
        const { data: savedImages, error: insertError } = await supabaseAdmin
            .from("product_images")
            .insert(uploadedImages)
            .select();

        if (insertError) {
            throw insertError;
        }

        const responseImages = savedImages.map((image) => {
            const { data: publicUrlData } = supabaseAdmin.storage
                .from(BUCKET_NAME)
                .getPublicUrl(image.storage_path);

            return {
                ...image,
                image_url: publicUrlData.publicUrl
            };
        });

        return res.status(201).json({
            success: true,
            message: "Product images uploaded successfully",
            data: responseImages
        });

    } catch (error) {
        console.error("[PRODUCT IMAGE UPLOAD ERROR]:", error);

        // Roll back uploaded files if database insertion fails
        if (uploadedStoragePaths.length > 0) {
            const { error: rollbackError } = await supabaseAdmin.storage
                .from(BUCKET_NAME)
                .remove(uploadedStoragePaths);

            if (rollbackError) {
                console.error(
                    "[PRODUCT IMAGE ROLLBACK ERROR]:",
                    rollbackError
                );
            }
        }

        if (error instanceof ApiError) {
            return next(error);
        }

        return next(
            new ApiError(500, "Unable to upload product images")
        );
    }
};

// ==========================================
// DELETE PRODUCT IMAGE
// ==========================================

const deleteProductImageById = async (req, res, next) => {
    try {
        const { id: productId, imageId } = req.params;

        // Find image belonging to this product
        const { data: image, error: findError } = await supabaseAdmin
            .from("product_images")
            .select("id, product_id, storage_path, is_primary")
            .eq("id", imageId)
            .eq("product_id", productId)
            .maybeSingle();

        if (findError) {
            throw findError;
        }

        if (!image) {
            throw new ApiError(404, "Product image not found");
        }

        // Delete database record
        const { error: deleteError } = await supabaseAdmin
            .from("product_images")
            .delete()
            .eq("id", imageId)
            .eq("product_id", productId);

        if (deleteError) {
            throw deleteError;
        }

        // Delete the corresponding Storage object
        try {
            await deleteProductImage(image.storage_path);
        } catch (storageError) {
            console.error(
                "[PRODUCT IMAGE STORAGE DELETE ERROR]:",
                storageError
            );

            return next(
                new ApiError(
                    500,
                    "Image record deleted, but storage cleanup failed"
                )
            );
        }

        return res.status(200).json({
            success: true,
            message: "Product image deleted successfully",
            data: {
                id: image.id,
                productId
            }
        });

    } catch (error) {
        console.error("[PRODUCT IMAGE DELETE ERROR]:", error);

        if (error instanceof ApiError) {
            return next(error);
        }

        return next(
            new ApiError(500, "Unable to delete product image")
        );
    }
};

// ==========================================
// SET PRIMARY PRODUCT IMAGE
// ==========================================

const setPrimaryProductImage = async (req, res, next) => {
    try {
        const { id: productId, imageId } = req.params;

        // Verify image belongs to product
        const { data: image, error: findError } = await supabaseAdmin
            .from("product_images")
            .select("id")
            .eq("id", imageId)
            .eq("product_id", productId)
            .maybeSingle();

        if (findError) {
            throw findError;
        }

        if (!image) {
            throw new ApiError(404, "Product image not found");
        }

        // Remove primary status from existing images
        const { error: resetError } = await supabaseAdmin
            .from("product_images")
            .update({ is_primary: false })
            .eq("product_id", productId);

        if (resetError) {
            throw resetError;
        }

        // Set selected image as primary
        const { data: updatedImage, error: updateError } = await supabaseAdmin
            .from("product_images")
            .update({ is_primary: true })
            .eq("id", imageId)
            .eq("product_id", productId)
            .select()
            .single();

        if (updateError) {
            throw updateError;
        }

        return res.status(200).json({
            success: true,
            message: "Primary product image updated successfully",
            data: updatedImage
        });

    } catch (error) {
        console.error("[SET PRIMARY IMAGE ERROR]:", error);

        if (error instanceof ApiError) {
            return next(error);
        }

        return next(
            new ApiError(500, "Unable to update primary product image")
        );
    }
};

// ==========================================
// EXPORTS
// ==========================================

module.exports = {
    uploadProductImages,
    deleteProductImageById,
    setPrimaryProductImage
};
