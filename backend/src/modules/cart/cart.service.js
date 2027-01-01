const ApiError = require("../../utils/ApiError");
const { withImageUrls } = require("../products/product-image.service");
const {
    requiredFields,
    customizationItems,
    isComplete,
    selectWithCustomization
} = require("../products/product-customization");
const { getAvailableStock } = require("../../utils/stock");
const { loadLineImages, publicLines } = require("../../services/quotation.lines");
const files = require("./customization.files");

// An accepted quotation: one cart line at the seller's price. Its quantities
// are part of the quotation.
const describeQuotation = (item, links) => {
    const { service_requests: request, products: _products, product_materials: _materials, ...rest } = item;
    const quotation = request?.requirements?.quotation || {};
    const validUntil = quotation.validUntil || null;
    const available = request?.status === "quoted" && !(validUntil && new Date(validUntil) < new Date());
    const lines = request ? publicLines(request, links) : [];
    const total = lines.reduce((sum, line) => sum + line.line_total_paise, 0);

    return {
        ...rest,
        products: null,
        material: null,
        quotation: {
            request_number: request?.request_number || "",
            title: request?.title || "Quotation",
            valid_until: validUntil,
            delivery_paise: Math.max(0, Number(quotation.deliveryChargePaise) || 0),
            lines
        },
        is_available: available,
        needs_customization: false,
        unit_price_paise: available ? total : null,
        line_total_paise: available ? total : null,
        price_changed: false
    };
};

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

    // Personalised product without (all of) the customer's details, e.g. the
    // seller asked for a photo after this line was added.
    const needsCustomization =
        Boolean(product) && !isComplete(item.customization, requiredFields(product));

    const available =
        Boolean(product && product.status === "active") &&
        materialAvailable &&
        !needsCustomization;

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
        needs_customization: needsCustomization,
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

// Adds a short-lived viewing link to each photo the customer uploaded.
const withPreviews = async (userId, items) => {
    const links = await files.signFiles(
        items.flatMap((item) => files.ownPaths(userId, item.customization))
    );

    return items.map((item) => {
        const details = customizationItems(item.customization);
        if (details.length === 0) return item;

        return {
            ...item,
            customization: {
                items: details.map((detail) => ({ ...detail, preview_url: links[detail.path] || null }))
            }
        };
    });
};

// ==========================================
// GET CUSTOMER CART WITH ITEMS
// ==========================================

// The cart and its lines come in one trip to the database.
const CART_WITH_ITEMS = `
        *,
        cart_items (
            id,
            cart_id,
            product_id,
            service_request_id,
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
            ),
            product_materials (
                additional_price_paise,
                is_active,
                materials (
                    id,
                    name
                )
            ),
            service_requests (
                id,
                user_id,
                request_number,
                title,
                status,
                quoted_price_paise,
                requirements
            )
        )
    `;

const getCart = async (supabase, userId) => {
    const { data: found, error } = await selectWithCustomization((columns) => supabase
        .from("carts")
        .select(columns)
        .eq("user_id", userId)
        .eq("status", "active")
        .order("created_at", { referencedTable: "cart_items", ascending: false })
        .order("id", { referencedTable: "cart_items", ascending: false })
        .maybeSingle(), CART_WITH_ITEMS);

    if (error) {
        console.error("[GET CART ERROR]:", error);
        throw new ApiError(500, "Unable to retrieve your cart");
    }

    // First visit: an empty cart is made.
    const { cart_items: items = [], ...cart } = found || await getOrCreateCart(supabase, userId);

    const [stock, links] = await Promise.all([
        getAvailableStock(items.map((item) => item.product_id)),
        loadLineImages(items.map((item) => item.service_requests).filter(Boolean))
    ]);
    const describedItems = await withPreviews(userId, items.map((item) => (item.service_request_id
        ? describeQuotation(item, links)
        : { ...describeCartItem(item), available_quantity: stock[item.product_id] ?? null }
    )));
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

// Returns { price, fields }: fields lists the details the customer must give.
const checkCartProduct = async (supabase, productId, materialId) => {
    const { data: product, error: productError } = await selectWithCustomization(
        (columns) => supabase
            .from("products")
            .select(columns)
            .eq("id", productId)
            .eq("status", "active")
            .maybeSingle(),
        "id, base_price_paise, sale_price_paise, is_customizable, customization_fields, status"
    );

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

    return { price: finalPrice, fields: requiredFields(product) };
};

// Refuses more units than the store has, counting the customer's other
// cart lines of the same product (another material, for example).
const checkStock = async (supabase, cartId, productId, quantity, exceptItemId = null) => {
    const available = (await getAvailableStock([productId]))[productId];
    if (available === undefined) return;

    const { data, error } = await supabase
        .from("cart_items")
        .select("id, quantity")
        .eq("cart_id", cartId)
        .eq("product_id", productId);

    if (error) {
        console.error("[CART STOCK CHECK ERROR]:", error);
        throw new ApiError(500, "Unable to check your cart");
    }

    const inCart = (data || [])
        .filter((item) => item.id !== exceptItemId)
        .reduce((total, item) => total + item.quantity, 0);

    if (quantity + inCart <= available) return;

    throw new ApiError(400, available === 0
        ? "This product is out of stock"
        : `Only ${available} left in stock${inCart ? `, and ${inCart} already in your cart` : ""}`);
};

// ==========================================
// FIND EXISTING CART ITEM
// Plain lines only: personalised lines are never combined, each one
// carries its own photo or text.
// ==========================================

const findCartItem = async (supabase, cartId, productId, materialId) => {
    let query = supabase
        .from("cart_items")
        .select("*")
        .eq("cart_id", cartId)
        .eq("product_id", productId)
        .eq("customization", "{}");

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
    { productId, materialId = null, quantity = 1 }
) => {
    if (!productId) {
        throw new ApiError(400, "Product ID is required");
    }

    if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 99) {
        throw new ApiError(400, "Quantity must be between 1 and 99");
    }

    const { price, fields } = await checkCartProduct(
        supabase,
        productId,
        materialId
    );

    if (fields.length > 0) {
        throw new ApiError(
            400,
            "This product is personalised. Open its page and add your details first."
        );
    }

    const cart = await getOrCreateCart(supabase, userId);

    await checkStock(supabase, cart.id, productId, quantity);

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
// ADD A PERSONALISED ITEM TO THE CART
// texts: { fieldId: text }; uploads: multer files whose field name is the
// field id. Everything the seller asks for must be there. Always a new line.
// ==========================================

const addCustomItem = async (
    supabase,
    userId,
    { productId, materialId = null, quantity = 1, texts = {} },
    uploads = []
) => {
    const { price, fields } = await checkCartProduct(supabase, productId, materialId);

    if (fields.length === 0) {
        throw new ApiError(400, "This product cannot be personalised. Refresh the page and try again.");
    }

    // Check everything before storing anything.
    const answers = fields.map((field) => {
        if (field.type === "text") {
            const value = typeof texts[field.id] === "string" ? texts[field.id].trim() : "";
            if (!value) throw new ApiError(400, `Fill in "${field.label}" to add this product to your cart`);
            if (value.length > field.maxLength) {
                throw new ApiError(400, `"${field.label}" can be up to ${field.maxLength} characters`);
            }
            return { field, value };
        }

        const file = uploads.find((entry) => entry.fieldname === field.id);
        if (!file) throw new ApiError(400, `Upload "${field.label}" to add this product to your cart`);
        files.checkFile(file, field);
        return { field, file };
    });

    const cart = await getOrCreateCart(supabase, userId);
    await checkStock(supabase, cart.id, productId, quantity);
    const items = [];

    try {
        for (const { field, value, file } of answers) {
            const detail = { field_id: field.id, type: field.type, label: field.label };
            items.push(file
                ? { ...detail, ...(await files.storeFile(userId, file, field.type)) }
                : { ...detail, value });
        }

        const { data, error } = await supabase
            .from("cart_items")
            .insert({
                cart_id: cart.id,
                product_id: productId,
                material_id: materialId,
                quantity,
                customization: { items },
                price_at_addition_paise: price
            })
            .select("*")
            .single();

        if (error) {
            console.error("[ADD CUSTOM CART ITEM ERROR]:", error);
            throw new ApiError(500, "Unable to add product to cart");
        }

        return data;
    } catch (error) {
        // Nothing uses the files already stored.
        await files.removeFiles(items.map((item) => item.path).filter(Boolean));
        throw error;
    }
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

    const { data: current } = await supabase
        .from("cart_items")
        .select("product_id, service_request_id, quantity")
        .eq("id", itemId)
        .eq("cart_id", cart.id)
        .maybeSingle();

    if (current?.service_request_id) {
        throw new ApiError(400, "The quantity is part of your quotation. Ask us for changes in My Requests.");
    }

    // Fewer units are always fine, also when the stock has dropped.
    if (current && quantity > current.quantity) {
        await checkStock(supabase, cart.id, current.product_id, quantity, itemId);
    }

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
        .select("id, customization")
        .maybeSingle();

    if (error) {
        console.error("[REMOVE CART ITEM ERROR]:", error);
        throw new ApiError(500, "Unable to remove cart item");
    }

    if (!data) {
        throw new ApiError(404, "Cart item not found");
    }

    await files.releaseFiles(supabase, userId, [data]);

    return { id: data.id };
};

// ==========================================
// CLEAR CUSTOMER CART
// ==========================================

const clearCart = async (supabase, userId) => {
    const cart = await getOrCreateCart(supabase, userId);

    const { data, error } = await supabase
        .from("cart_items")
        .delete()
        .eq("cart_id", cart.id)
        .select("id, customization");

    if (error) {
        console.error("[CLEAR CART ERROR]:", error);
        throw new ApiError(500, "Unable to clear your cart");
    }

    await files.releaseFiles(supabase, userId, data);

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
// failed, so one stale line cannot block the rest. Personalised products
// need the customer's details, which a guest cart never holds: skipped too.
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
            quantity: Math.min(99, (previous?.quantity || 0) + quantity)
        });
    }

    const cart = await getOrCreateCart(supabase, userId);
    let merged = 0;
    let skipped = 0;

    for (const item of wanted.values()) {
        let price;
        try {
            const product = await checkCartProduct(supabase, item.productId, item.materialId);
            if (product.fields.length > 0) {
                skipped += 1;
                continue;
            }
            price = product.price;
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
    addCustomItem,
    mergeItems,
    updateItemQuantity,
    removeItem,
    clearCart
};
