const ApiError = require("../../utils/ApiError");

// ==========================================
// GET OR CREATE CUSTOMER CART
// ==========================================

const getOrCreateCart = async (supabase, userId) => {
    const { data: existingCart, error: findError } = await supabase
        .from("carts")
        .select("*")
        .eq("user_id", userId)
        .eq("status", "active")
        .maybeSingle();

    if (findError) {
        console.error("[GET CART ERROR]:", findError);
        throw new ApiError(500, "Unable to retrieve your cart");
    }

    if (existingCart) return existingCart;

    const { data: newCart, error: createError } = await supabase
        .from("carts")
        .insert({ user_id: userId, status: "active" })
        .select("*")
        .single();

    if (createError) {
        // Handle a concurrent request creating the same customer's cart.
        if (createError.code === "23505") {
            const { data: retryCart, error: retryError } = await supabase
                .from("carts")
                .select("*")
                .eq("user_id", userId)
                .eq("status", "active")
                .maybeSingle();

            if (!retryError && retryCart) return retryCart;
        }

        console.error("[CREATE CART ERROR]:", createError);
        throw new ApiError(500, "Unable to create your cart");
    }

    return newCart;
};

// ==========================================
// GET CUSTOMER CART WITH ITEMS
// ==========================================

const getCart = async (supabase, userId) => {
    const cart = await getOrCreateCart(supabase, userId);

    const { data: items, error } = await supabase
        .from("cart_items")
        .select(`
            id,
            cart_id,
            product_id,
            material_id,
            quantity,
            customization,
            price_at_addition_paise,
            created_at,
            updated_at,
            products (
                id,
                name,
                slug,
                base_price_paise,
                sale_price_paise,
                status
            )
        `)
        .eq("cart_id", cart.id)
        .order("created_at", { ascending: false });

    if (error) {
        console.error("[GET CART ITEMS ERROR]:", error);
        throw new ApiError(500, "Unable to retrieve cart items");
    }

    return {
        ...cart,
        items: items || []
    };
};

// ==========================================
// VALIDATE PRODUCT AND CALCULATE PRICE
// ==========================================

const calculateItemPrice = async (supabase, productId, materialId) => {
    const { data: product, error: productError } = await supabase
        .from("products")
        .select("id, base_price_paise, sale_price_paise, status")
        .eq("id", productId)
        .eq("status", "active")
        .maybeSingle();

    if (productError) {
        console.error("[CART PRODUCT CHECK ERROR]:", productError);
        throw new ApiError(500, "Unable to verify product");
    }

    if (!product) {
        throw new ApiError(404, "Product not found or unavailable");
    }

    const basePrice = Number(
        product.sale_price_paise ?? product.base_price_paise
    );

    if (!Number.isSafeInteger(basePrice) || basePrice < 0) {
        throw new ApiError(500, "Product pricing is invalid");
    }

    let additionalPrice = 0;

    if (materialId) {
        const { data: productMaterial, error: materialError } = await supabase
            .from("product_materials")
            .select(`
                additional_price_paise,
                is_active,
                materials (
                    id,
                    is_active
                )
            `)
            .eq("product_id", productId)
            .eq("material_id", materialId)
            .eq("is_active", true)
            .maybeSingle();

        if (materialError) {
            console.error("[CART MATERIAL CHECK ERROR]:", materialError);
            throw new ApiError(500, "Unable to verify selected material");
        }

        if (
            !productMaterial ||
            !productMaterial.materials ||
            !productMaterial.materials.is_active
        ) {
            throw new ApiError(
                400,
                "Selected material is unavailable for this product"
            );
        }

        additionalPrice = Number(productMaterial.additional_price_paise);

        if (
            !Number.isSafeInteger(additionalPrice) ||
            additionalPrice < 0
        ) {
            throw new ApiError(500, "Material pricing is invalid");
        }
    }

    const finalPrice = basePrice + additionalPrice;

    if (!Number.isSafeInteger(finalPrice)) {
        throw new ApiError(400, "Calculated product price is too high");
    }

    return finalPrice;
};

// ==========================================
// FIND EXISTING CART ITEM
// ==========================================

const findCartItem = async (supabase, cartId, productId, materialId) => {
    let query = supabase
        .from("cart_items")
        .select("*")
        .eq("cart_id", cartId)
        .eq("product_id", productId);

    query = materialId
        ? query.eq("material_id", materialId)
        : query.is("material_id", null);

    const { data, error } = await query.maybeSingle();

    if (error) {
        console.error("[FIND CART ITEM ERROR]:", error);
        throw new ApiError(500, "Unable to check cart item");
    }

    return data;
};

// ==========================================
// ADD ITEM TO CART
// ==========================================

const addItem = async (
    supabase,
    userId,
    { productId, materialId = null, quantity = 1, customization = {} }
) => {
    if (!productId) {
        throw new ApiError(400, "Product ID is required");
    }

    if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 99) {
        throw new ApiError(400, "Quantity must be between 1 and 99");
    }

    if (
        !customization ||
        typeof customization !== "object" ||
        Array.isArray(customization)
    ) {
        throw new ApiError(400, "Customization must be a valid object");
    }

    const price = await calculateItemPrice(
        supabase,
        productId,
        materialId
    );

    const cart = await getOrCreateCart(supabase, userId);

    const existingItem = await findCartItem(
        supabase,
        cart.id,
        productId,
        materialId
    );

    if (existingItem) {
        const newQuantity = existingItem.quantity + quantity;

        if (newQuantity > 99) {
            throw new ApiError(400, "Maximum cart quantity is 99");
        }

        const { data, error } = await supabase
            .from("cart_items")
            .update({
                quantity: newQuantity,
                customization,
                price_at_addition_paise: price,
                updated_at: new Date().toISOString()
            })
            .eq("id", existingItem.id)
            .eq("cart_id", cart.id)
            .select("*")
            .single();

        if (error) {
            console.error("[UPDATE CART ITEM ERROR]:", error);
            throw new ApiError(500, "Unable to update cart item");
        }

        return data;
    }

    const { data, error } = await supabase
        .from("cart_items")
        .insert({
            cart_id: cart.id,
            product_id: productId,
            material_id: materialId,
            quantity,
            customization,
            price_at_addition_paise: price
        })
        .select("*")
        .single();

    if (error) {
        console.error("[ADD CART ITEM ERROR]:", error);

        if (error.code === "23505") {
            throw new ApiError(
                409,
                "This item was added to your cart in another request. Please refresh your cart."
            );
        }

        throw new ApiError(500, "Unable to add product to cart");
    }

    return data;
};

// ==========================================
// UPDATE CART ITEM QUANTITY
// ==========================================

const updateItemQuantity = async (
    supabase,
    userId,
    itemId,
    quantity
) => {
    if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 99) {
        throw new ApiError(400, "Quantity must be between 1 and 99");
    }

    const cart = await getOrCreateCart(supabase, userId);

    const { data, error } = await supabase
        .from("cart_items")
        .update({
            quantity,
            updated_at: new Date().toISOString()
        })
        .eq("id", itemId)
        .eq("cart_id", cart.id)
        .select("*")
        .maybeSingle();

    if (error) {
        console.error("[UPDATE CART QUANTITY ERROR]:", error);
        throw new ApiError(500, "Unable to update cart quantity");
    }

    if (!data) {
        throw new ApiError(404, "Cart item not found");
    }

    return data;
};

// ==========================================
// REMOVE CART ITEM
// ==========================================

const removeItem = async (supabase, userId, itemId) => {
    const cart = await getOrCreateCart(supabase, userId);

    const { data, error } = await supabase
        .from("cart_items")
        .delete()
        .eq("id", itemId)
        .eq("cart_id", cart.id)
        .select("id")
        .maybeSingle();

    if (error) {
        console.error("[REMOVE CART ITEM ERROR]:", error);
        throw new ApiError(500, "Unable to remove cart item");
    }

    if (!data) {
        throw new ApiError(404, "Cart item not found");
    }

    return { id: data.id };
};

// ==========================================
// CLEAR CUSTOMER CART
// ==========================================

const clearCart = async (supabase, userId) => {
    const cart = await getOrCreateCart(supabase, userId);

    const { error } = await supabase
        .from("cart_items")
        .delete()
        .eq("cart_id", cart.id);

    if (error) {
        console.error("[CLEAR CART ERROR]:", error);
        throw new ApiError(500, "Unable to clear your cart");
    }

    return { cartId: cart.id };
};

// ==========================================
// EXPORTS
// ==========================================

module.exports = {
    getOrCreateCart,
    getCart,
    addItem,
    updateItemQuantity,
    removeItem,
    clearCart
};
