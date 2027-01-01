const { supabaseAdmin } = require("../../database/supabase");
const ApiError = require("../../utils/ApiError");
const { withImageUrls, uploadProductImage, deleteProductImage } = require("../products/product-image.service");
const { selectWithCustomization } = require("../products/product-customization");
const { fail, requireRow, slugify, cleanSearch } = require("./seller.helpers");
const { notifyStockChanges } = require("../../services/sellerNotifications");

// ==========================================
// PRODUCTS (all statuses) WITH STOCK
// ==========================================

const SELLER_PRODUCT_SELECT = `
    id, category_id, name, slug, sku, short_description, description,
    base_price_paise, sale_price_paise, cost_price_paise, status,
    is_featured, is_customizable, customization_fields, color, specifications, warranty,
    weight_grams, created_at, updated_at,
    categories ( id, name ),
    product_images ( id, storage_path, alt_text, is_primary, sort_order ),
    product_materials ( material_id, additional_price_paise, is_active, materials ( id, name ) )
`;

// Stock rows keyed by product id (inventory is staff-only, so the
// signed-in seller's client is used).
const getStockMap = async (supabase, productIds) => {
    if (productIds.length === 0) return {};

    const { data, error } = await supabase
        .from("inventory")
        .select("product_id, quantity_on_hand, quantity_reserved, low_stock_threshold, track_inventory, updated_at")
        .in("product_id", productIds);

    if (error) fail(error, "Unable to load stock levels");

    return Object.fromEntries((data || []).map((row) => [row.product_id, row]));
};

// Used until migration 033 adds the seller detail columns.
const BASIC_PRODUCT_SELECT = SELLER_PRODUCT_SELECT
    .replace("cost_price_paise, ", "")
    .replace(" color, specifications, warranty,", "");

const listProducts = async (supabase) => {
    const run = (columns) => supabaseAdmin
        .from("products")
        .select(columns)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(1000);

    let { data, error } = await selectWithCustomization(run, SELLER_PRODUCT_SELECT);

    if (error?.code === "42703") {
        ({ data, error } = await selectWithCustomization(run, BASIC_PRODUCT_SELECT));
    }

    if (error) fail(error, "Unable to load products");

    const stock = await getStockMap(supabase, (data || []).map((product) => product.id));

    return (data || []).map((product) => ({
        ...product,
        product_images: withImageUrls(product.product_images),
        inventory: stock[product.id] || null
    }));
};

// Saves the new image order; the first id becomes sort_order 0.
const reorderProductImages = async (productId, imageIds) => {
    const { data: images, error } = await supabaseAdmin
        .from("product_images")
        .select("id")
        .eq("product_id", productId);

    if (error) fail(error, "Unable to load product images");

    const known = new Set((images || []).map((image) => image.id));

    if (imageIds.length !== known.size || !imageIds.every((id) => known.has(id))) {
        throw new ApiError(400, "The image list does not match this product's images");
    }

    // One small update per image, sent together rather than one after another.
    const results = await Promise.all(
        imageIds.map((id, index) =>
            supabaseAdmin
                .from("product_images")
                .update({ sort_order: index })
                .eq("id", id)
                .eq("product_id", productId)
        )
    );

    const updateError = results.find((result) => result.error)?.error;
    if (updateError) fail(updateError, "Unable to reorder product images");

    return { productId, imageIds };
};

// ==========================================
// CATEGORIES
// ==========================================

const listCategories = async (supabase) => {
    const { data, error } = await supabase
        .from("categories")
        .select("id, name, slug, description, image_url, is_active, sort_order, created_at, updated_at")
        .order("sort_order", { ascending: true })
        .order("name", { ascending: true });

    if (error) fail(error, "Unable to load categories");

    // Product counts per category (all statuses except archived).
    const { data: products, error: countError } = await supabaseAdmin
        .from("products")
        .select("category_id, status")
        .neq("status", "archived");

    if (countError) fail(countError, "Unable to count category products");

    const counts = {};
    for (const product of products || []) {
        counts[product.category_id] = (counts[product.category_id] || 0) + 1;
    }

    return (data || []).map((category) => ({
        ...category,
        product_count: counts[category.id] || 0
    }));
};

const uniqueCategorySlug = async (supabase, name, exceptId = null) => {
    const base = slugify(name) || "category";
    let slug = base;

    for (let attempt = 2; attempt < 50; attempt += 1) {
        let query = supabase.from("categories").select("id").eq("slug", slug).limit(1);
        if (exceptId) query = query.neq("id", exceptId);

        const { data, error } = await query;
        if (error) fail(error, "Unable to check category name");
        if (!data || data.length === 0) return slug;

        slug = `${base}-${attempt}`;
    }

    throw new ApiError(409, "Choose a different category name");
};

const createCategory = async (supabase, input) => {
    const row = {
        name: input.name,
        slug: await uniqueCategorySlug(supabase, input.name),
        description: input.description || null,
        image_url: input.imageUrl || null,
        is_active: input.isActive !== false,
        sort_order: input.sortOrder ?? 0
    };

    const { data, error } = await supabase
        .from("categories")
        .insert(row)
        .select("*")
        .single();

    if (error) fail(error, "Unable to create category");

    return { ...data, product_count: 0 };
};

const updateCategory = async (supabase, categoryId, input) => {
    const row = {};

    if (input.name !== undefined) {
        row.name = input.name;
        row.slug = await uniqueCategorySlug(supabase, input.name, categoryId);
    }
    if (input.description !== undefined) row.description = input.description || null;
    if (input.imageUrl !== undefined) row.image_url = input.imageUrl || null;
    if (input.isActive !== undefined) row.is_active = input.isActive;
    if (input.sortOrder !== undefined) row.sort_order = input.sortOrder;

    if (Object.keys(row).length === 0) {
        throw new ApiError(400, "No category changes were provided");
    }

    // A category with active products cannot be switched off.
    if (row.is_active === false) {
        const { count, error: countError } = await supabaseAdmin
            .from("products")
            .select("id", { count: "exact", head: true })
            .eq("category_id", categoryId)
            .eq("status", "active");

        if (countError) fail(countError, "Unable to check category products");

        if (count > 0) {
            throw new ApiError(
                409,
                `This category has ${count} active product${count === 1 ? "" : "s"}. Move or deactivate them first.`
            );
        }
    }

    const { data, error } = await supabase
        .from("categories")
        .update(row)
        .eq("id", categoryId)
        .select("*");

    if (error) fail(error, "Unable to update category");

    return requireRow(data, "Category not found");
};

// Uploads a category image to storage and saves its public URL.
const uploadCategoryImage = async (supabase, categoryId, file) => {
    if (!file) throw new ApiError(400, "Choose an image to upload");

    const { data: existing, error } = await supabase
        .from("categories")
        .select("id, image_url")
        .eq("id", categoryId)
        .maybeSingle();

    if (error) fail(error, "Unable to load category");
    requireRow(existing, "Category not found");

    const uploaded = await uploadProductImage(`categories/${categoryId}`, file);

    const updated = await updateCategory(supabase, categoryId, { imageUrl: uploaded.imageUrl });

    // Remove the previous file when it was stored by us.
    const marker = "/product-images/";
    if (existing.image_url && existing.image_url.includes(`${marker}categories/`)) {
        const oldPath = existing.image_url.split(marker)[1];
        await deleteProductImage(oldPath).catch(() => {});
    }

    return updated;
};

// Only an empty category can be deleted: products (archived ones too) keep
// a link to their category.
const deleteCategory = async (supabase, categoryId) => {
    const { data: existing, error: readError } = await supabase
        .from("categories")
        .select("id, image_url")
        .eq("id", categoryId)
        .maybeSingle();

    if (readError) fail(readError, "Unable to load category");
    requireRow(existing, "Category not found");

    const { data: products, error: productError } = await supabaseAdmin
        .from("products")
        .select("status")
        .eq("category_id", categoryId);

    if (productError) fail(productError, "Unable to check category products");

    const total = (products || []).length;
    if (total > 0) {
        const archived = products.filter((product) => product.status === "archived").length;
        throw new ApiError(
            409,
            `This category has ${total} product${total === 1 ? "" : "s"}${archived ? ` (${archived} archived)` : ""}. ` +
                "Move them to another category first, or make this category inactive."
        );
    }

    const { data, error } = await supabase
        .from("categories")
        .delete()
        .eq("id", categoryId)
        .select("id");

    // A product was added to it a moment ago.
    if (error?.code === "23503") {
        throw new ApiError(409, "This category has products. Move them to another category first.");
    }
    if (error) fail(error, "Unable to delete category");
    // The category exists but the database did not allow the delete.
    if (!data || data.length === 0) {
        throw new ApiError(503, "Deleting categories needs the latest database update (migration 044).");
    }

    const marker = "/product-images/";
    if (existing.image_url && existing.image_url.includes(`${marker}categories/`)) {
        await deleteProductImage(existing.image_url.split(marker)[1]).catch(() => {});
    }

    return { id: categoryId, deleted: true };
};

// ==========================================
// INVENTORY
// ==========================================

const MOVEMENT_LABELS = {
    stock_received: "Stock Added",
    stock_adjusted: "Stock Adjusted",
    stock_sold: "Stock Sold",
    stock_reserved: "Stock Reserved",
    stock_released: "Reservation Released",
    stock_returned: "Stock Returned"
};

const INBOUND_MOVEMENTS = new Set(["stock_received", "stock_released", "stock_returned"]);

const listInventory = async (supabase, { search } = {}) => {
    let query = supabaseAdmin
        .from("products")
        .select("id, name, sku, status, categories ( id, name )")
        .neq("status", "archived")
        .order("name", { ascending: true })
        .limit(1000);

    const term = cleanSearch(search);
    if (term) query = query.or(`name.ilike.%${term}%,sku.ilike.%${term}%`);

    const { data: products, error } = await query;
    if (error) fail(error, "Unable to load inventory");

    const stock = await getStockMap(supabase, (products || []).map((product) => product.id));

    return (products || []).map((product) => ({
        ...product,
        inventory: stock[product.id] || {
            product_id: product.id,
            quantity_on_hand: 0,
            quantity_reserved: 0,
            low_stock_threshold: 5,
            track_inventory: true,
            updated_at: null,
            is_new: true
        }
    }));
};

const getMovements = async (supabase, productId, limit = 50) => {
    const { data, error } = await supabase
        .from("inventory_movements")
        .select("id, movement_type, quantity, reason, reference_id, created_at")
        .eq("product_id", productId)
        .order("created_at", { ascending: false })
        .limit(limit);

    if (error) fail(error, "Unable to load stock history");

    // Quantities are stored positive. Adjustments record their direction as
    // an "Increase: " / "Decrease: " prefix on the reason.
    return (data || []).map((movement) => {
        const match = /^(Increase|Decrease): ?/.exec(movement.reason || "");
        const direction = match
            ? (match[1] === "Increase" ? "in" : "out")
            : (INBOUND_MOVEMENTS.has(movement.movement_type) ? "in" : "out");

        return {
            ...movement,
            reason: match ? movement.reason.slice(match[0].length) : movement.reason,
            direction,
            label: MOVEMENT_LABELS[movement.movement_type] || movement.movement_type
        };
    });
};

const ensureProduct = async (productId) => {
    const { data, error } = await supabaseAdmin
        .from("products")
        .select("id, name")
        .eq("id", productId)
        .maybeSingle();

    if (error) fail(error, "Unable to load product");
    return requireRow(data, "Product not found");
};

const getInventoryRow = async (supabase, productId) => {
    const { data, error } = await supabase
        .from("inventory")
        .select("*")
        .eq("product_id", productId)
        .maybeSingle();

    if (error) fail(error, "Unable to load stock level");

    return data;
};

// Adds, removes or sets stock, and records the movement.
// mode: "add" | "remove" | "set"
const adjustStock = async (supabase, userId, productId, { mode, quantity, reason }) => {
    const product = await ensureProduct(productId);

    const current = await getInventoryRow(supabase, productId);
    const onHand = current?.quantity_on_hand ?? 0;
    const reserved = current?.quantity_reserved ?? 0;

    let next = onHand;
    if (mode === "add") next = onHand + quantity;
    if (mode === "remove") next = onHand - quantity;
    if (mode === "set") next = quantity;

    if (next < 0) {
        throw new ApiError(400, `Only ${onHand} in stock; you cannot remove ${quantity}.`);
    }

    if (next < reserved) {
        throw new ApiError(400, `${reserved} units are reserved for orders; stock cannot go below that.`);
    }

    if (next === onHand) {
        throw new ApiError(400, "The stock level is unchanged.");
    }

    // Only change the stock if it is still what we read (avoids lost updates).
    let saved;
    if (current) {
        const { data, error } = await supabase
            .from("inventory")
            .update({ quantity_on_hand: next })
            .eq("product_id", productId)
            .eq("quantity_on_hand", onHand)
            .select("*");

        if (error) fail(error, "Unable to update stock");
        if (!data || data.length === 0) {
            throw new ApiError(409, "Stock changed while you were editing. Refresh and try again.");
        }
        saved = data[0];
    } else {
        const { data, error } = await supabase
            .from("inventory")
            .insert({ product_id: productId, quantity_on_hand: next })
            .select("*")
            .single();

        if (error) fail(error, "Unable to create stock record");
        saved = data;
    }

    const difference = next - onHand;

    const { error: movementError } = await supabase
        .from("inventory_movements")
        .insert({
            product_id: productId,
            movement_type: difference > 0 && mode === "add" ? "stock_received" : "stock_adjusted",
            quantity: Math.abs(difference),
            reason: `${difference > 0 ? "Increase" : "Decrease"}: ${reason || (difference > 0 ? "Stock added" : "Stock removed")}`.slice(0, 500),
            performed_by: userId
        });

    if (movementError) fail(movementError, "Stock was updated but the history entry could not be saved");

    if (next < onHand && current.track_inventory !== false) {
        notifyStockChanges([{
            productId,
            name: product.name,
            before: onHand - reserved,
            after: next - reserved,
            threshold: current.low_stock_threshold ?? 5
        }]);
    }

    return saved;
};

const updateInventorySettings = async (supabase, productId, { lowStockThreshold, trackInventory }) => {
    await ensureProduct(productId);

    const current = await getInventoryRow(supabase, productId);
    const changes = {};
    if (lowStockThreshold !== undefined) changes.low_stock_threshold = lowStockThreshold;
    if (trackInventory !== undefined) changes.track_inventory = trackInventory;

    if (Object.keys(changes).length === 0) {
        throw new ApiError(400, "No stock settings were provided");
    }

    const query = current
        ? supabase.from("inventory").update(changes).eq("product_id", productId).select("*")
        : supabase.from("inventory").insert({ product_id: productId, ...changes }).select("*");

    const { data, error } = await query;
    if (error) fail(error, "Unable to save stock settings");

    return requireRow(data, "Product not found");
};

module.exports = {
    listProducts,
    reorderProductImages,
    listCategories,
    createCategory,
    updateCategory,
    deleteCategory,
    uploadCategoryImage,
    listInventory,
    getMovements,
    adjustStock,
    updateInventorySettings
};
