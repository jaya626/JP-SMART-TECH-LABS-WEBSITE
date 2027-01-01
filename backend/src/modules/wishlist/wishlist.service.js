const ApiError = require("../../utils/ApiError");
const { withImageUrls } = require("../products/product-image.service");
const { requiredFields, selectWithCustomization } = require("../products/product-customization");

// ==========================================
// GET OR CREATE CUSTOMER WISHLIST
// ==========================================

const getOrCreateWishlist = async (supabase, userId) => {
    const { data: existing, error: findError } = await supabase
        .from("wishlists")
        .select("*")
        .eq("user_id", userId)
        .maybeSingle();

    if (findError) {
        console.error("[GET WISHLIST ERROR]:", findError);
        throw new ApiError(500, "Unable to retrieve your wishlist");
    }

    if (existing) return existing;

    const { data: created, error: createError } = await supabase
        .from("wishlists")
        .insert({ user_id: userId })
        .select("*")
        .single();

    if (createError) {
        if (createError.code === "23505") {
            const { data: retry, error: retryError } = await supabase
                .from("wishlists")
                .select("*")
                .eq("user_id", userId)
                .maybeSingle();

            if (!retryError && retry) return retry;
        }

        console.error("[CREATE WISHLIST ERROR]:", createError);
        throw new ApiError(500, "Unable to create your wishlist");
    }

    return created;
};

// ==========================================
// GET CUSTOMER WISHLIST
// ==========================================

// The wishlist and its products come in one trip to the database.
const WISHLIST_WITH_ITEMS = `
        *,
        wishlist_items (
            id,
            wishlist_id,
            product_id,
            created_at,
            products (
                id,
                name,
                slug,
                short_description,
                base_price_paise,
                sale_price_paise,
                status,
                is_customizable,
                customization_fields,
                categories (
                    id,
                    name
                ),
                product_images (
                    id,
                    storage_path,
                    alt_text,
                    is_primary,
                    sort_order
                )
            )
        )
    `;

const getWishlist = async (supabase, userId) => {
    const { data: found, error } = await selectWithCustomization((columns) => supabase
        .from("wishlists")
        .select(columns)
        .eq("user_id", userId)
        .order("created_at", { referencedTable: "wishlist_items", ascending: false })
        .order("id", { referencedTable: "wishlist_items", ascending: false })
        .maybeSingle(), WISHLIST_WITH_ITEMS);

    if (error) {
        console.error("[GET WISHLIST ERROR]:", error);
        throw new ApiError(500, "Unable to retrieve your wishlist");
    }

    const { wishlist_items: items = [], ...wishlist } = found || await getOrCreateWishlist(supabase, userId);

    return {
        ...wishlist,
        items: items.map((item) =>
            item.products
                ? {
                    ...item,
                    products: {
                        ...item.products,
                        requires_customization: requiredFields(item.products).length > 0,
                        product_images: withImageUrls(item.products.product_images)
                    }
                }
                : item
        )
    };
};

// ==========================================
// ADD PRODUCT TO WISHLIST
// ==========================================

const addItem = async (supabase, userId, productId) => {
    if (!productId) {
        throw new ApiError(400, "Product ID is required");
    }

    const { data: product, error: productError } = await supabase
        .from("products")
        .select("id")
        .eq("id", productId)
        .eq("status", "active")
        .maybeSingle();

    if (productError) {
        console.error("[WISHLIST PRODUCT CHECK ERROR]:", productError);
        throw new ApiError(500, "Unable to verify product");
    }

    if (!product) {
        throw new ApiError(404, "Product not found or unavailable");
    }

    const wishlist = await getOrCreateWishlist(supabase, userId);

    const { data: item, error } = await supabase
        .from("wishlist_items")
        .insert({
            wishlist_id: wishlist.id,
            product_id: productId
        })
        .select("*")
        .single();

    if (error) {
        if (error.code === "23505") {
            throw new ApiError(409, "Product is already in your wishlist");
        }

        console.error("[ADD WISHLIST ITEM ERROR]:", error);
        throw new ApiError(500, "Unable to add product to wishlist");
    }

    return item;
};

// ==========================================
// REMOVE PRODUCT FROM WISHLIST
// ==========================================

const removeItem = async (supabase, userId, productId) => {
    const wishlist = await getOrCreateWishlist(supabase, userId);

    const { data, error } = await supabase
        .from("wishlist_items")
        .delete()
        .eq("wishlist_id", wishlist.id)
        .eq("product_id", productId)
        .select("id, product_id")
        .maybeSingle();

    if (error) {
        console.error("[REMOVE WISHLIST ITEM ERROR]:", error);
        throw new ApiError(500, "Unable to remove product from wishlist");
    }

    if (!data) {
        throw new ApiError(404, "Product not found in your wishlist");
    }

    return data;
};

// ==========================================
// CLEAR CUSTOMER WISHLIST
// ==========================================

const clearWishlist = async (supabase, userId) => {
    const wishlist = await getOrCreateWishlist(supabase, userId);

    const { error } = await supabase
        .from("wishlist_items")
        .delete()
        .eq("wishlist_id", wishlist.id);

    if (error) {
        console.error("[CLEAR WISHLIST ERROR]:", error);
        throw new ApiError(500, "Unable to clear your wishlist");
    }

    return { wishlistId: wishlist.id };
};

// ==========================================
// EXPORTS
// ==========================================

module.exports = {
    getOrCreateWishlist,
    getWishlist,
    addItem,
    removeItem,
    clearWishlist
};
