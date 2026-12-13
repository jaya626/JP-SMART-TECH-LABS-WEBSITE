const crypto = require("crypto");
const path = require("path");

const { supabaseAdmin } = require("../../database/supabase");
const ApiError = require("../../utils/ApiError");
const { fail, requireRow, isMissingTable } = require("./seller.helpers");

// ==========================================
// HOME PAGE OFFER BANNERS (migration 036)
// Sellers manage them on the Coupons page. Images live in the public
// "promo-banners" bucket and are uploaded with the service role after
// the seller check (authorize + RLS on promo_banners).
// ==========================================

const BUCKET = "promo-banners";
const MIGRATION_MESSAGE = "Offer banners need the latest database update (migration 036).";

const CONTENT_TYPES = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" };

const publicUrl = (imagePath) =>
    imagePath ? supabaseAdmin.storage.from(BUCKET).getPublicUrl(imagePath).data.publicUrl : null;

const missing = (error) => isMissingTable(error) || ["PGRST202", "42883"].includes(error?.code);

const toBanner = (row) => ({
    id: row.id,
    title: row.title || "",
    subtitle: row.subtitle || "",
    imagePath: row.image_path,
    imageUrl: publicUrl(row.image_path),
    linkUrl: row.link_url || "",
    buttonLabel: row.button_label || "",
    couponId: row.coupon_id || null,
    sortOrder: row.sort_order,
    isActive: row.is_active,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at
});

// Request body (camelCase, already validated) -> table columns.
const toRow = (input) => {
    const map = {
        title: "title",
        subtitle: "subtitle",
        linkUrl: "link_url",
        buttonLabel: "button_label",
        couponId: "coupon_id",
        sortOrder: "sort_order",
        isActive: "is_active",
        startsAt: "starts_at",
        endsAt: "ends_at"
    };

    const row = {};
    Object.entries(map).forEach(([key, column]) => {
        if (input[key] === undefined) return;
        const value = input[key];
        row[column] = value === "" ? null : value;
    });
    return row;
};

const uploadImage = async (file) => {
    const extension = path.extname(file.originalname || "").toLowerCase();
    const contentType = CONTENT_TYPES[extension];
    if (!contentType) throw new ApiError(400, "Banner images must be JPG, PNG or WebP");

    const imagePath = `banners/${Date.now()}-${crypto.randomUUID()}${extension}`;
    const { error } = await supabaseAdmin.storage.from(BUCKET).upload(imagePath, file.buffer, {
        contentType,
        cacheControl: "604800",
        upsert: false
    });

    if (error) {
        if (/bucket not found/i.test(error.message || "")) throw new ApiError(503, MIGRATION_MESSAGE);
        throw new ApiError(500, "Unable to upload the banner image");
    }

    return imagePath;
};

const removeImage = (imagePath) =>
    imagePath ? supabaseAdmin.storage.from(BUCKET).remove([imagePath]).catch(() => {}) : Promise.resolve();

const listBanners = async (supabase) => {
    const { data, error } = await supabase
        .from("promo_banners")
        .select("*")
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: false });

    if (error) {
        if (missing(error)) throw new ApiError(503, MIGRATION_MESSAGE);
        fail(error, "Unable to load banners");
    }

    return (data || []).map(toBanner);
};

const createBanner = async (supabase, userId, input, file) => {
    if (!file) throw new ApiError(400, "Choose a banner image");

    const imagePath = await uploadImage(file);
    const { data, error } = await supabase
        .from("promo_banners")
        .insert({ ...toRow(input), image_path: imagePath, created_by: userId })
        .select("*")
        .single();

    if (error) {
        await removeImage(imagePath);
        if (missing(error)) throw new ApiError(503, MIGRATION_MESSAGE);
        fail(error, "Unable to save the banner");
    }

    return toBanner(data);
};

const updateBanner = async (supabase, bannerId, input, file) => {
    const row = toRow(input);

    let previousPath = null;
    if (file) {
        const { data: existing, error: readError } = await supabase
            .from("promo_banners")
            .select("image_path")
            .eq("id", bannerId)
            .maybeSingle();
        if (readError) fail(readError, "Unable to load the banner");
        previousPath = requireRow(existing, "Banner not found").image_path;
        row.image_path = await uploadImage(file);
    }

    if (Object.keys(row).length === 0) throw new ApiError(400, "No banner changes were provided");

    const { data, error } = await supabase
        .from("promo_banners")
        .update(row)
        .eq("id", bannerId)
        .select("*");

    if (error) {
        if (row.image_path) await removeImage(row.image_path);
        if (missing(error)) throw new ApiError(503, MIGRATION_MESSAGE);
        fail(error, "Unable to update the banner");
    }

    const banner = requireRow(data, "Banner not found");
    if (previousPath) await removeImage(previousPath);
    return toBanner(banner);
};

const deleteBanner = async (supabase, bannerId) => {
    const { data, error } = await supabase
        .from("promo_banners")
        .delete()
        .eq("id", bannerId)
        .select("id, image_path");

    if (error) {
        if (missing(error)) throw new ApiError(503, MIGRATION_MESSAGE);
        fail(error, "Unable to delete the banner");
    }

    const banner = requireRow(data, "Banner not found");
    await removeImage(banner.image_path);
    return { id: banner.id, deleted: true };
};

// Public list for the home page. Returns [] until migration 036 is applied,
// so the home page simply hides the offers section.
const listPublicBanners = async (client) => {
    const { data, error } = await client.rpc("public_promo_banners");

    if (error) {
        // The offers slider is optional: hide it rather than break the page.
        if (!missing(error)) console.error("Offer banners failed to load:", error.message);
        return [];
    }

    return (data || []).map((row) => ({
        id: row.id,
        title: row.title || "",
        subtitle: row.subtitle || "",
        imageUrl: publicUrl(row.image_path),
        linkUrl: row.link_url || "",
        buttonLabel: row.button_label || "",
        coupon: row.coupon_code
            ? {
                code: row.coupon_code,
                description: row.coupon_description || "",
                discountType: row.coupon_discount_type,
                discountValue: Number(row.coupon_discount_value),
                minOrderPaise: Number(row.coupon_min_order_paise || 0),
                expiresAt: row.coupon_expires_at
            }
            : null
    }));
};

module.exports = {
    BUCKET,
    toRow,
    listBanners,
    createBanner,
    updateBanner,
    deleteBanner,
    listPublicBanners
};
