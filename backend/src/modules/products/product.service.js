
const { supabaseAdmin } = require("../../database/supabase");
const ApiError = require("../../utils/ApiError");
const { withImageUrls } = require("./product-image.service");
const {
    requiredFields,
    isMissingCustomizationColumn,
    withoutCustomizationColumn,
    selectWithCustomization
} = require("./product-customization");
const { getAvailableStock } = require("../../utils/stock");

// Sort options for product listings.
// Every option ends with "id" so the order is stable across pages:
// infinite scroll never repeats or skips products with equal values.
// What the shopper pays: the sale price when there is one (migration 042).
const SELLING_PRICE = "selling_price_paise";

const PRODUCT_SORTS = {
    newest: [["created_at", false], ["id", false]],
    price_asc: [[SELLING_PRICE, true], ["id", true]],
    price_desc: [[SELLING_PRICE, false], ["id", false]],
    name_asc: [["name", true], ["id", true]]
};

const attachImageUrls = (product) =>
    product
        ? {
            ...product,
            product_images: withImageUrls(product.product_images),
            // The customer must add their own text, photo or video to buy it.
            requires_customization: requiredFields(product).length > 0
        }
        : product;

const PRODUCT_SELECT = `
    id,
    category_id,
    name,
    slug,
    sku,
    short_description,
    description,
    base_price_paise,
    sale_price_paise,
    status,
    is_featured,
    is_customizable,
    customization_fields,
    weight_grams,
    length_mm,
    width_mm,
    height_mm,
    seo_title,
    seo_description,
    color,
    specifications,
    warranty,
    created_at,
    updated_at,
    categories (
        id,
        name,
        slug
    ),
    product_images (
        id,
        storage_path,
        alt_text,
        is_primary,
        sort_order
    ),
    product_materials (
        material_id,
        additional_price_paise,
        is_active,
        materials (
            id,
            name,
            slug,
            properties
        )
    )
`;

// Lightweight selection for Shop product listings
const PRODUCT_LIST_SELECT = `
    id,
    category_id,
    name,
    slug,
    sku,
    short_description,
    base_price_paise,
    sale_price_paise,
    status,
    is_customizable,
    customization_fields,
    created_at,
    categories (
        id,
        name,
        slug
    ),
    product_images (
        id,
        storage_path,
        alt_text,
        is_primary,
        sort_order
    )
`;

// ==========================================
// HELPERS
// ==========================================

const slugify = (value) =>
    value
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");

// exceptId: the product being edited, so it can keep its own value.
const generateUniqueValue = async (table, column, baseValue, exceptId = null) => {
    let value = baseValue;
    let counter = 1;

    while (true) {
        let query = supabaseAdmin
            .from(table)
            .select("id")
            .eq(column, value);

        if (exceptId) query = query.neq("id", exceptId);

        const { data, error } = await query.limit(1);

        if (error) {
            throw new ApiError(500, "Unable to verify product uniqueness");
        }

        if (!data || data.length === 0) {
            return value;
        }

        counter += 1;
        value = `${baseValue}-${counter}`;
    }
};

const validateCategory = async (categoryId) => {
    const { data, error } = await supabaseAdmin
        .from("categories")
        .select("id")
        .eq("id", categoryId)
        .eq("is_active", true)
        .maybeSingle();

    if (error) {
        throw new ApiError(500, "Unable to verify product category");
    }

    if (!data) {
        throw new ApiError(400, "Category does not exist or is inactive");
    }
};

const validateMaterials = async (materialIds = []) => {
    if (!Array.isArray(materialIds)) {
        throw new ApiError(400, "Material IDs must be an array");
    }

    if (new Set(materialIds).size !== materialIds.length) {
        throw new ApiError(400, "Duplicate material IDs are not allowed");
    }

    if (materialIds.length === 0) {
        return;
    }

    const { data, error } = await supabaseAdmin
        .from("materials")
        .select("id")
        .in("id", materialIds)
        .eq("is_active", true);

    if (error) {
        throw new ApiError(500, "Unable to verify product materials");
    }

    if (!data || data.length !== materialIds.length) {
        throw new ApiError(400, "One or more materials are invalid or inactive");
    }
};

const mapProductInput = (input) => {
    const fields = {
        name: "name",
        categoryId: "category_id",
        slug: "slug",
        sku: "sku",
        shortDescription: "short_description",
        description: "description",
        basePricePaise: "base_price_paise",
        salePricePaise: "sale_price_paise",
        status: "status",
        isFeatured: "is_featured",
        isCustomizable: "is_customizable",
        customizationFields: "customization_fields",
        weightGrams: "weight_grams",
        lengthMm: "length_mm",
        widthMm: "width_mm",
        heightMm: "height_mm",
        seoTitle: "seo_title",
        seoDescription: "seo_description",
        color: "color",
        costPricePaise: "cost_price_paise",
        specifications: "specifications",
        warranty: "warranty"
    };

    const result = {};

    for (const [inputKey, databaseKey] of Object.entries(fields)) {
        if (Object.prototype.hasOwnProperty.call(input, inputKey)) {
            result[databaseKey] = input[inputKey];
        }
    }

    return result;
};

// Columns added by migration 033. Until it is applied the database
// rejects them, so a write is retried once without them.
const SELLER_ONLY_COLUMNS = ["color", "cost_price_paise", "specifications", "warranty"];

const isMissingSellerColumn = (error) =>
    Boolean(error) &&
    ["PGRST204", "42703"].includes(error.code) &&
    SELLER_ONLY_COLUMNS.some((column) => String(error.message || "").includes(column));

const withoutSellerColumns = (payload) => {
    const copy = { ...payload };
    SELLER_ONLY_COLUMNS.forEach((column) => delete copy[column]);
    return copy;
};

// Never saved without the customer details: the seller would think the
// product asks for a photo when it does not.
const requireCustomizationColumn = (error) => {
    if (isMissingCustomizationColumn(error)) {
        throw new ApiError(503, "Product customisation needs the latest database update (migration 041).");
    }
};

const validatePrices = (basePrice, salePrice) => {
    if (
        salePrice !== undefined &&
        salePrice !== null &&
        Number(salePrice) >= Number(basePrice)
    ) {
        throw new ApiError(400, "Sale price must be less than base price");
    }
};

// ==========================================
// CREATE PRODUCT
// ==========================================

const createProduct = async (input) => {
    await validateCategory(input.categoryId);
    await validateMaterials(input.materialIds || []);

    const baseSlug = slugify(input.slug || input.name);

    if (!baseSlug) {
        throw new ApiError(400, "A valid product slug could not be generated");
    }

    const slug = await generateUniqueValue(
        "products",
        "slug",
        baseSlug
    );

    const skuBase = input.sku
        ? input.sku.trim()
        : `JP-${Date.now()}`;

    const sku = await generateUniqueValue(
        "products",
        "sku",
        skuBase
    );

    validatePrices(input.basePricePaise, input.salePricePaise);

    const productPayload = {
        ...mapProductInput(input),
        slug,
        sku,
        status: input.status || "draft"
    };

    const insertProduct = (payload) => supabaseAdmin
        .from("products")
        .insert(payload)
        .select("*")
        .single();

    let { data: product, error } = await insertProduct(productPayload);

    if (isMissingSellerColumn(error)) {
        ({ data: product, error } = await insertProduct(withoutSellerColumns(productPayload)));
    }

    requireCustomizationColumn(error);

    if (error) {
        if (process.env.NODE_ENV !== "production") {
            console.error("[PRODUCT CREATE ERROR]:", {
                message: error.message,
                code: error.code,
                details: error.details,
                hint: error.hint
            });
        }

        throw new ApiError(500, "Unable to create product");
    }

    if (input.materialIds && input.materialIds.length > 0) {
        const materialRows = input.materialIds.map((materialId) => ({
            product_id: product.id,
            material_id: materialId
        }));

        const { error: materialError } = await supabaseAdmin
            .from("product_materials")
            .insert(materialRows);

        if (materialError) {
            await supabaseAdmin
                .from("products")
                .delete()
                .eq("id", product.id);

            throw new ApiError(500, "Unable to assign product materials");
        }
    }

    return product;
};

// ==========================================
// LIST PRODUCTS - OPTIMIZED
// ==========================================

const getProducts = async (filters = {}, isAdmin = false, columns = PRODUCT_LIST_SELECT, priceColumn = SELLING_PRICE) => {
    const page = Math.max(1, Number(filters.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(filters.limit) || 12));
    const from = (page - 1) * limit;
    const to = from + limit - 1;

    let query = supabaseAdmin
        .from("products")
        .select(columns, { count: "exact" });

    if (!isAdmin) {
        query = query.eq("status", "active");
    } else if (filters.status) {
        query = query.eq("status", filters.status);
    }

    if (filters.search) {
        // Remove characters that have special meaning in PostgREST filters.
        // ";" is dropped too: it never appears in a product name and makes
        // search text look like SQL to the database firewall.
        const search = filters.search.trim().replace(/[,%()*"\\;]/g, "");

        if (search) {
            query = query.or(
                `name.ilike.%${search}%,sku.ilike.%${search}%,short_description.ilike.%${search}%`
            );
        }
    }

    if (filters.categoryId) {
        query = query.eq("category_id", filters.categoryId);
    }

    if (filters.materialId) {
        const { data: matchingProducts, error: materialError } =
            await supabaseAdmin
                .from("product_materials")
                .select("product_id")
                .eq("material_id", filters.materialId)
                .eq("is_active", true);

        if (materialError) {
            if (process.env.NODE_ENV !== "production") {
                console.error("[PRODUCT MATERIAL FILTER ERROR]:", {
                    message: materialError.message,
                    code: materialError.code,
                    details: materialError.details,
                    hint: materialError.hint
                });
            }

            throw new ApiError(500, "Unable to filter products by material");
        }

        const productIds = (matchingProducts || []).map(
            (item) => item.product_id
        );

        if (productIds.length === 0) {
            return {
                products: [],
                pagination: {
                    page,
                    limit,
                    total: 0,
                    totalPages: 0
                }
            };
        }

        query = query.in("id", productIds);
    }

    if (filters.minPrice !== undefined) {
        query = query.gte(priceColumn, Number(filters.minPrice));
    }

    if (filters.maxPrice !== undefined) {
        query = query.lte(priceColumn, Number(filters.maxPrice));
    }

    if (filters.featured === "true") {
        query = query.eq("is_featured", true);
    }

    const sortColumns = PRODUCT_SORTS[filters.sort] || PRODUCT_SORTS.newest;

    for (const [column, ascending] of sortColumns) {
        query = query.order(column === SELLING_PRICE ? priceColumn : column, { ascending });
    }

    const { data, error, count, status } = await query.range(from, to);

    // Migration 042 not applied yet: use the price before any sale.
    if (error?.code === "42703" && priceColumn === SELLING_PRICE && String(error.message).includes(SELLING_PRICE)) {
        return getProducts(filters, isAdmin, columns, "base_price_paise");
    }

    // A page past the last one is empty, not an error.
    if (error?.code === "PGRST103" && page > 1) {
        const { pagination } = await getProducts({ ...filters, page: 1, limit: 1 }, isAdmin, columns, priceColumn);
        return {
            products: [],
            pagination: { page, limit, total: pagination.total, totalPages: Math.ceil(pagination.total / limit) }
        };
    }

    // Migration 041 not applied yet: list without the new column.
    if (isMissingCustomizationColumn(error) && columns === PRODUCT_LIST_SELECT) {
        return getProducts(filters, isAdmin, withoutCustomizationColumn(columns), priceColumn);
    }

    // Supabase's firewall answers some search text (anything that looks
    // like SQL) with a 403 page before the database is reached. Nothing
    // can match such text, so the shopper gets "no results", not an error.
    if (error && filters.search && (status === 403 || !error.code)) {
        return {
            products: [],
            pagination: { page, limit, total: 0, totalPages: 0 }
        };
    }

    if (error) {
        if (process.env.NODE_ENV !== "production") {
            console.error("[PRODUCT LIST ERROR]:", {
                message: error.message,
                code: error.code,
                details: error.details,
                hint: error.hint
            });
        }

        throw new ApiError(500, "Unable to retrieve products");
    }

    return {
        // Cards only need to know that details are required, not which.
        products: (data || []).map((row) => {
            const { customization_fields: _fields, ...product } = attachImageUrls(row);
            return product;
        }),
        pagination: {
            page,
            limit,
            total: count || 0,
            totalPages: Math.ceil((count || 0) / limit)
        }
    };
};

// ==========================================
// GET PRODUCT BY ID - FULL DETAILS
// ==========================================

// Columns added by migration 033; dropped from the query if that
// migration has not been applied yet, so product pages keep working.
const SELLER_DETAIL_COLUMNS = /^\s*(color|specifications|warranty),\n/gm;

const getProductById = async (id, isAdmin = false) => {
    const run = (select) => {
        let query = supabaseAdmin
            .from("products")
            .select(select)
            .eq("id", id);

        if (!isAdmin) {
            query = query.eq("status", "active");
        }

        return query.maybeSingle();
    };

    let { data, error } = await selectWithCustomization(run, PRODUCT_SELECT);

    if (error?.code === "42703") {
        ({ data, error } = await selectWithCustomization(run, PRODUCT_SELECT.replace(SELLER_DETAIL_COLUMNS, "")));
    }

    if (error) {
        if (process.env.NODE_ENV !== "production") {
            console.error("[PRODUCT DETAILS ERROR]:", {
                message: error.message,
                code: error.code,
                details: error.details,
                hint: error.hint
            });
        }

        throw new ApiError(500, "Unable to retrieve product");
    }

    if (!data) {
        throw new ApiError(404, "Product not found");
    }

    const stock = await getAvailableStock([data.id]);

    return {
        ...attachImageUrls(data),
        // null: stock is not tracked, so there is no limit.
        available_quantity: stock[data.id] ?? null
    };
};

// ==========================================
// UPDATE PRODUCT
// ==========================================

// Changes only what was ticked or unticked, so the materials that stay
// keep their extra price.
const saveProductMaterials = async (productId, materialIds) => {
    const table = () => supabaseAdmin.from("product_materials");

    const { data: current, error: readError } = await table()
        .select("material_id, is_active")
        .eq("product_id", productId);

    if (readError) {
        throw new ApiError(500, "Unable to update product materials");
    }

    const saved = new Map((current || []).map((row) => [row.material_id, row.is_active]));
    const added = materialIds.filter((materialId) => !saved.has(materialId));
    const switchedOn = materialIds.filter((materialId) => saved.get(materialId) === false);
    const removed = [...saved.keys()].filter((materialId) => !materialIds.includes(materialId));

    if (added.length > 0) {
        const { error } = await table()
            .insert(added.map((materialId) => ({ product_id: productId, material_id: materialId })));
        if (error) throw new ApiError(500, "Unable to assign product materials");
    }

    if (switchedOn.length > 0) {
        const { error } = await table()
            .update({ is_active: true })
            .eq("product_id", productId)
            .in("material_id", switchedOn);
        if (error) throw new ApiError(500, "Unable to update product materials");
    }

    if (removed.length > 0) {
        const { error } = await table()
            .delete()
            .eq("product_id", productId)
            .in("material_id", removed);
        if (error) throw new ApiError(500, "Unable to update product materials");
    }
};

const updateProduct = async (id, input) => {
    const { data: existingProduct, error: findError } = await supabaseAdmin
        .from("products")
        .select("id, base_price_paise, sale_price_paise")
        .eq("id", id)
        .maybeSingle();

    if (findError) {
        throw new ApiError(500, "Unable to verify product");
    }

    if (!existingProduct) {
        throw new ApiError(404, "Product not found");
    }

    if (input.categoryId) {
        await validateCategory(input.categoryId);
    }

    if (input.materialIds !== undefined) {
        await validateMaterials(input.materialIds);
    }

    const basePrice = input.basePricePaise !== undefined
        ? input.basePricePaise
        : existingProduct.base_price_paise;

    const salePrice = input.salePricePaise !== undefined
        ? input.salePricePaise
        : existingProduct.sale_price_paise;

    validatePrices(basePrice, salePrice);

    const updatePayload = mapProductInput(input);

    if (input.slug) {
        const baseSlug = slugify(input.slug);

        updatePayload.slug = await generateUniqueValue(
            "products",
            "slug",
            baseSlug,
            id
        );
    }

    if (input.sku) {
        updatePayload.sku = await generateUniqueValue(
            "products",
            "sku",
            input.sku.trim(),
            id
        );
    }

    if (
        Object.keys(updatePayload).length === 0 &&
        input.materialIds === undefined
    ) {
        throw new ApiError(400, "No valid product fields provided");
    }

    if (Object.keys(updatePayload).length > 0) {
        const saveProduct = (payload) => supabaseAdmin
            .from("products")
            .update(payload)
            .eq("id", id);

        let { error: updateError } = await saveProduct(updatePayload);

        if (isMissingSellerColumn(updateError)) {
            const reduced = withoutSellerColumns(updatePayload);
            updateError = Object.keys(reduced).length > 0
                ? (await saveProduct(reduced)).error
                : null;
        }

        requireCustomizationColumn(updateError);

        if (updateError) {
            if (process.env.NODE_ENV !== "production") {
                console.error("[PRODUCT UPDATE ERROR]:", {
                    message: updateError.message,
                    code: updateError.code,
                    details: updateError.details,
                    hint: updateError.hint
                });
            }

            throw new ApiError(500, "Unable to update product");
        }
    }

    if (input.materialIds !== undefined) {
        await saveProductMaterials(id, input.materialIds);
    }

    return getProductById(id, true);
};

// ==========================================
// ARCHIVE PRODUCT
// ==========================================

const archiveProduct = async (id) => {
    const { data, error } = await supabaseAdmin
        .from("products")
        .update({ status: "archived" })
        .eq("id", id)
        .neq("status", "archived")
        .select("id")
        .maybeSingle();

    if (error) {
        if (process.env.NODE_ENV !== "production") {
            console.error("[PRODUCT ARCHIVE ERROR]:", {
                message: error.message,
                code: error.code,
                details: error.details,
                hint: error.hint
            });
        }

        throw new ApiError(500, "Unable to archive product");
    }

    if (!data) {
        throw new ApiError(404, "Product not found or already archived");
    }

    return {
        id: data.id,
        message: "Product archived successfully"
    };
};

module.exports = {
    createProduct,
    getProducts,
    getProductById,
    updateProduct,
    archiveProduct
};
