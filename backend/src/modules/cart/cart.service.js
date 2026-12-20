const ApiError = require("../../utils/ApiError");
const { withImageUrls } = require("../products/product-image.service");

// Current price and availability of one cart line.
// Prices come from the live product (not the price saved when the item was
// added), so the cart always matches what checkout will charge.
const describeCartItem = (item) => {
    const product = item.products;
    const selection = item.product_materials;

    // RLS hides archived products and inactive materials, so a missing
    // relation means the line can no longer be bought.
    const materialAvailable =
        !item.material_id ||
        Boolean(selection?.is_active && selection?.materials);

    const available =
        Boolean(product && product.status === "active") && materialAvailable;

    const basePrice = product
        ? Number(product.sale_price_paise ?? product.base_price_paise)
        : null;

    const unitPrice = available
        ? basePrice + Number(selection?.additional_price_paise || 0)
        : null;

    const { product_materials: _selection, ...rest } = item;

    return {
        ...rest,
        products: product
            ? {
                ...product,
                product_images: withImageUrls(product.product_images)
            }
            : null,
        material: selection?.materials
            ? { id: selection.materials.id, name: selection.materials.name }
            : null,
        is_available: available,
        unit_price_paise: unitPrice,
        line_total_paise: available ? unitPrice * item.quantity : null,
        price_changed:
            available && unitPrice !== Number(item.price_at_addition_paise)
    };
};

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
                status,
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
            ),
            product_materials (
                additional_price_paise,
                is_active,
                materials (
                    id,
                    name
                )
            )
        `)
        .eq("cart_id", cart.id)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false });

    if (error) {
        console.error("[GET CART ITEMS ERROR]:", error);
        throw new ApiError(500, "Unable to retrieve cart items");
    }

    const describedItems = (items || []).map(describeCartItem);
    const availableItems = describedItems.filter((item) => item.is_available);

    return {
        ...cart,
        items: describedItems,
        summary: {
            line_count: describedItems.length,
            item_count: describedItems.reduce(
                (total, item) => total + item.quantity,
                0
            ),
            subtotal_paise: availableItems.reduce(
                (total, item) => total + item.line_total_paise,
                0
            ),
            has_unavailable_items:
                availableItems.length !== describedItems.length
        }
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

// ==========================================
// MERGE A GUEST CART AFTER SIGN-IN
// The browser's guest cart joins the account cart. A product (with the
// same material) already in the account cart stays one line with the
// larger of the two quantities, so the same item is never counted twice.
// Products or materials that can no longer be bought are skipped, not
// failed, so one stale line cannot block the rest.
// ==========================================

const MAX_MERGE_ITEMS = 50;

const mergeItems = async (supabase, userId, items = []) => {
    if (!Array.isArray(items) || items.length > MAX_MERGE_ITEMS) {
        throw new ApiError(400, `A cart can merge at most ${MAX_MERGE_ITEMS} items`);
    }

    // The same product and material twice in the guest cart: one line.
    const wanted = new Map();
    for (const item of items) {
        const key = `${item.productId}:${item.materialId || ""}`;
        const quantity = Math.min(99, Math.max(1, Number(item.quantity) || 1));
        const previous = wanted.get(key);
        wanted.set(key, {
            productId: item.productId,
            materialId: item.materialId || null,
            customization: item.customization || {},
            quantity: Math.min(99, (previous?.quantity || 0) + quantity)
        });
    }

    const cart = await getOrCreateCart(supabase, userId);
    let merged = 0;
    let skipped = 0;

    for (const item of wanted.values()) {
        let price;
        try {
            price = await calculateItemPrice(supabase, item.productId, item.materialId);
        } catch (error) {
            if (error?.statusCode >= 500) throw error;
            skipped += 1;
            continue;
        }

        const existing = await findCartItem(supabase, cart.id, item.productId, item.materialId);

        if (existing) {
            const quantity = Math.max(existing.quantity, item.quantity);
            if (quantity !== existing.quantity) {
                const { error } = await supabase
                    .from("cart_items")
                    .update({ quantity, price_at_addition_paise: price, updated_at: new Date().toISOString() })
                    .eq("id", existing.id)
                    .eq("cart_id", cart.id);
                if (error) {
                    console.error("[MERGE CART ITEM ERROR]:", error);
                    throw new ApiError(500, "Unable to merge your cart");
                }
            }
            merged += 1;
            continue;
        }

        const { error } = await supabase.from("cart_items").insert({
            cart_id: cart.id,
            product_id: item.productId,
            material_id: item.materialId,
            quantity: item.quantity,
            customization: item.customization,
            price_at_addition_paise: price
        });

        // Added by a parallel request a moment ago: already there.
        if (error && error.code !== "23505") {
            console.error("[MERGE CART INSERT ERROR]:", error);
            throw new ApiError(500, "Unable to merge your cart");
        }
        merged += 1;
    }

    const result = await getCart(supabase, userId);
    return { ...result, merge: { merged, skipped } };
};

module.exports = {
    getOrCreateCart,
    getCart,
    addItem,
    mergeItems,
    updateItemQuantity,
    removeItem,
    clearCart
};
