
const { supabaseAdmin } = require("../../database/supabase");
const ApiError = require("../../utils/ApiError");

// ==========================================
// CATEGORY SELECT FIELDS
// ==========================================

const CATEGORY_SELECT = `
    id,
    name,
    slug,
    description,
    image_url,
    is_active,
    sort_order,
    created_at,
    updated_at
`;

// ==========================================
// GET ALL ACTIVE CATEGORIES
// CUSTOMER PUBLIC API
// ==========================================

const getActiveCategories = async () => {
    const { data, error } = await supabaseAdmin
        .from("categories")
        .select(CATEGORY_SELECT)
        .eq("is_active", true)
        .order("sort_order", { ascending: true })
        .order("name", { ascending: true });

    if (error) {
        console.error("Get categories error:", error);

        throw new ApiError(
            500,
            "Unable to retrieve categories"
        );
    }

    return data || [];
};

// ==========================================
// GET CATEGORY BY ID
// CUSTOMER PUBLIC API
// ==========================================

const getCategoryById = async (categoryId) => {
    const { data, error } = await supabaseAdmin
        .from("categories")
        .select(CATEGORY_SELECT)
        .eq("id", categoryId)
        .eq("is_active", true)
        .maybeSingle();

    if (error) {
        console.error("Get category error:", error);

        throw new ApiError(
            500,
            "Unable to retrieve category"
        );
    }

    if (!data) {
        throw new ApiError(
            404,
            "Category not found"
        );
    }

    return data;
};

// ==========================================
// EXPORTS
// ==========================================

module.exports = {
    getActiveCategories,
    getCategoryById
};
