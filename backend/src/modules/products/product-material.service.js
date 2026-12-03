
const { supabaseAdmin } = require("../../database/supabase");
const ApiError = require("../../utils/ApiError");

// ==========================================
// CHECK PRODUCT
// ==========================================

const validateProduct = async (productId) => {
    const { data: product, error } = await supabaseAdmin
        .from("products")
        .select("id")
        .eq("id", productId)
        .maybeSingle();

    if (error) {
        console.error("[PRODUCT MATERIAL PRODUCT CHECK ERROR]:", error);
        throw new ApiError(500, "Unable to verify product");
    }

    if (!product) {
        throw new ApiError(404, "Product not found");
    }

    return product;
};

// ==========================================
// CHECK ACTIVE MATERIAL
// ==========================================

const validateMaterial = async (materialId) => {
    const { data: material, error } = await supabaseAdmin
        .from("materials")
        .select("id, name, slug, is_active")
        .eq("id", materialId)
        .eq("is_active", true)
        .maybeSingle();

    if (error) {
        console.error("[MATERIAL VALIDATION ERROR]:", error);
        throw new ApiError(500, "Unable to verify material");
    }

    if (!material) {
        throw new ApiError(404, "Active material not found");
    }

    return material;
};

// ==========================================
// GET ALL ACTIVE MATERIALS
// ==========================================

const getAllMaterials = async () => {
    const { data, error } = await supabaseAdmin
        .from("materials")
        .select(`
            id,
            name,
            slug,
            description,
            properties,
            image_url,
            is_active,
            sort_order
        `)
        .eq("is_active", true)
        .order("sort_order", { ascending: true });

    if (error) {
        console.error("[GET MATERIALS ERROR]:", error);
        throw new ApiError(500, "Unable to retrieve materials");
    }

    return data || [];
};

// ==========================================
// GET MATERIALS ASSIGNED TO PRODUCT
// ==========================================

const getProductMaterials = async (productId) => {
    await validateProduct(productId);

    const { data, error } = await supabaseAdmin
        .from("product_materials")
        .select(`
            product_id,
            material_id,
            additional_price_paise,
            is_active,
            created_at,
            materials (
                id,
                name,
                slug,
                description,
                properties,
                image_url,
                is_active
            )
        `)
        .eq("product_id", productId)
        .eq("is_active", true);

    if (error) {
        console.error("[GET PRODUCT MATERIALS ERROR]:", error);
        throw new ApiError(500, "Unable to retrieve product materials");
    }

    return data || [];
};

// ==========================================
// ASSIGN MATERIAL TO PRODUCT
// ==========================================

const assignMaterial = async (
    productId,
    materialId,
    additionalPricePaise = 0
) => {
    await validateProduct(productId);
    const material = await validateMaterial(materialId);

    const price = Number(additionalPricePaise);

    if (!Number.isSafeInteger(price) || price < 0) {
        throw new ApiError(
            400,
            "Additional price must be a non-negative integer in paise"
        );
    }

    // Check existing assignment
    const { data: existing, error: existingError } = await supabaseAdmin
        .from("product_materials")
        .select("product_id, material_id")
        .eq("product_id", productId)
        .eq("material_id", materialId)
        .maybeSingle();

    if (existingError) {
        console.error("[CHECK PRODUCT MATERIAL ERROR]:", existingError);
        throw new ApiError(500, "Unable to check material assignment");
    }

    if (existing) {
        throw new ApiError(
            409,
            "This material is already assigned to the product"
        );
    }

    const { data, error } = await supabaseAdmin
        .from("product_materials")
        .insert({
            product_id: productId,
            material_id: materialId,
            additional_price_paise: price,
            is_active: true
        })
        .select(`
            product_id,
            material_id,
            additional_price_paise,
            is_active,
            created_at,
            materials (
                id,
                name,
                slug
            )
        `)
        .single();

    if (error) {
        console.error("[ASSIGN PRODUCT MATERIAL ERROR]:", error);
        throw new ApiError(500, "Unable to assign material to product");
    }

    return data;
};

// ==========================================
// UPDATE MATERIAL ADDITIONAL PRICE
// ==========================================

const updateMaterialPrice = async (
    productId,
    materialId,
    additionalPricePaise
) => {
    await validateProduct(productId);

    const price = Number(additionalPricePaise);

    if (!Number.isSafeInteger(price) || price < 0) {
        throw new ApiError(
            400,
            "Additional price must be a non-negative integer in paise"
        );
    }

    const { data: existing, error: existingError } = await supabaseAdmin
        .from("product_materials")
        .select("product_id, material_id")
        .eq("product_id", productId)
        .eq("material_id", materialId)
        .maybeSingle();

    if (existingError) {
        console.error("[CHECK MATERIAL PRICE ERROR]:", existingError);
        throw new ApiError(500, "Unable to check product material");
    }

    if (!existing) {
        throw new ApiError(404, "Product material assignment not found");
    }

    const { data, error } = await supabaseAdmin
        .from("product_materials")
        .update({
            additional_price_paise: price
        })
        .eq("product_id", productId)
        .eq("material_id", materialId)
        .select(`
            product_id,
            material_id,
            additional_price_paise,
            is_active,
            materials (
                id,
                name,
                slug
            )
        `)
        .single();

    if (error) {
        console.error("[UPDATE MATERIAL PRICE ERROR]:", error);
        throw new ApiError(500, "Unable to update material pricing");
    }

    return data;
};

// ==========================================
// REMOVE MATERIAL FROM PRODUCT
// ==========================================

const removeMaterial = async (productId, materialId) => {
    await validateProduct(productId);

    const { data: existing, error: existingError } = await supabaseAdmin
        .from("product_materials")
        .select("product_id, material_id")
        .eq("product_id", productId)
        .eq("material_id", materialId)
        .maybeSingle();

    if (existingError) {
        console.error("[CHECK MATERIAL REMOVAL ERROR]:", existingError);
        throw new ApiError(500, "Unable to check product material");
    }

    if (!existing) {
        throw new ApiError(404, "Product material assignment not found");
    }

    const { error } = await supabaseAdmin
        .from("product_materials")
        .delete()
        .eq("product_id", productId)
        .eq("material_id", materialId);

    if (error) {
        console.error("[REMOVE PRODUCT MATERIAL ERROR]:", error);
        throw new ApiError(500, "Unable to remove material from product");
    }

    return {
        productId,
        materialId
    };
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
