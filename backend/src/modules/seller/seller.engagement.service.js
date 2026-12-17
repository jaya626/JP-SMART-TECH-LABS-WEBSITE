const { supabaseAdmin } = require("../../database/supabase");
const ApiError = require("../../utils/ApiError");
const { fail, requireRow, getProfilesByIds } = require("./seller.helpers");
const { withMediaUrls } = require("../products/review-media");

// ==========================================
// COUPONS
// discount_value: percentage in basis points (10% = 1000) or fixed paise.
// ==========================================

const couponState = (coupon, now = new Date()) => {
    if (!coupon.is_active) return "inactive";
    if (coupon.expires_at && new Date(coupon.expires_at) <= now) return "expired";
    if (coupon.max_uses && coupon.usage_count >= coupon.max_uses) return "exhausted";
    if (new Date(coupon.starts_at) > now) return "scheduled";
    return "active";
};

const listCoupons = async (supabase) => {
    const { data, error } = await supabase
        .from("coupons")
        .select("*")
        .order("created_at", { ascending: false });

    if (error) fail(error, "Unable to load coupons");

    const now = new Date();
    return (data || []).map((coupon) => ({ ...coupon, state: couponState(coupon, now) }));
};

const toCouponRow = (input) => {
    const map = {
        code: "code",
        description: "description",
        discountType: "discount_type",
        discountValue: "discount_value",
        maxDiscountPaise: "max_discount_paise",
        minOrderPaise: "min_order_paise",
        maxUses: "max_uses",
        maxUsesPerUser: "max_uses_per_user",
        startsAt: "starts_at",
        expiresAt: "expires_at",
        isActive: "is_active"
    };

    const row = {};
    for (const [key, column] of Object.entries(map)) {
        if (input[key] !== undefined) row[column] = input[key];
    }
    return row;
};

const createCoupon = async (supabase, input) => {
    const { data, error } = await supabase
        .from("coupons")
        .insert(toCouponRow(input))
        .select("*")
        .single();

    if (error) {
        if (error.code === "23505") throw new ApiError(409, "A coupon with this code already exists");
        fail(error, "Unable to create coupon");
    }

    return { ...data, state: couponState(data) };
};

const updateCoupon = async (supabase, couponId, input) => {
    const row = toCouponRow(input);
    if (Object.keys(row).length === 0) throw new ApiError(400, "No coupon changes were provided");

    // Usage limits cannot drop below what has already been used.
    if (row.max_uses !== undefined && row.max_uses !== null) {
        const { data: existing, error: readError } = await supabase
            .from("coupons")
            .select("usage_count")
            .eq("id", couponId)
            .maybeSingle();

        if (readError) fail(readError, "Unable to load coupon");
        requireRow(existing, "Coupon not found");

        if (row.max_uses < existing.usage_count) {
            throw new ApiError(400, `This coupon has already been used ${existing.usage_count} times.`);
        }
    }

    const { data, error } = await supabase
        .from("coupons")
        .update(row)
        .eq("id", couponId)
        .select("*");

    if (error) {
        if (error.code === "23505") throw new ApiError(409, "A coupon with this code already exists");
        fail(error, "Unable to update coupon");
    }

    const coupon = requireRow(data, "Coupon not found");
    return { ...coupon, state: couponState(coupon) };
};

// ==========================================
// INBOX (contact form messages)
// ==========================================

const listMessages = async (supabase) => {
    const { data, error } = await supabase
        .from("contact_messages")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(500);

    if (error) fail(error, "Unable to load messages");

    return data || [];
};

const updateMessage = async (supabase, userId, messageId, { status, adminNotes }) => {
    const row = {};

    if (status !== undefined) {
        row.status = status;
        if (status === "responded") row.responded_at = new Date().toISOString();
        if (status === "in_progress") row.assigned_to = userId;
    }

    if (adminNotes !== undefined) row.admin_notes = adminNotes || null;

    if (Object.keys(row).length === 0) throw new ApiError(400, "No changes were provided");

    const { data, error } = await supabase
        .from("contact_messages")
        .update(row)
        .eq("id", messageId)
        .select("*");

    if (error) fail(error, "Unable to update message");

    return requireRow(data, "Message not found");
};

// ==========================================
// REVIEWS
// ==========================================

const REVIEW_COLUMNS = `
    id, product_id, user_id, rating, title, review, is_verified_purchase,
    status, seller_response, seller_responded_at, created_at, updated_at,
    products ( id, name, sku )
`;

const listReviews = async (supabase) => {
    const query = (columns) => supabase
        .from("product_reviews")
        .select(columns)
        .order("created_at", { ascending: false })
        .limit(1000);

    // Photos and videos arrive with migration 035; before it, load without them.
    let { data, error } = await query(`${REVIEW_COLUMNS}, media`);
    if (error?.code === "42703") ({ data, error } = await query(REVIEW_COLUMNS));

    if (error) fail(error, "Unable to load reviews");

    const profiles = await getProfilesByIds((data || []).map((review) => review.user_id));

    return (data || []).map((review) => ({
        ...review,
        media: withMediaUrls(review.media),
        customer: {
            name: profiles[review.user_id]?.full_name || "Customer",
            email: profiles[review.user_id]?.email || null
        }
    }));
};

const updateReview = async (supabase, reviewId, { status, sellerResponse }) => {
    const row = {};

    if (status !== undefined) row.status = status;

    if (sellerResponse !== undefined) {
        const text = (sellerResponse || "").trim();
        row.seller_response = text || null;
        row.seller_responded_at = text ? new Date().toISOString() : null;
    }

    if (Object.keys(row).length === 0) throw new ApiError(400, "No review changes were provided");

    const { data, error } = await supabase
        .from("product_reviews")
        .update(row)
        .eq("id", reviewId)
        .select("id, status, seller_response, seller_responded_at, updated_at");

    if (error) fail(error, "Unable to update review");

    return requireRow(data, "Review not found");
};

// ==========================================
// CUSTOM STUDIO (service requests)
// ==========================================

const ATTACHMENT_BUCKET = "service-attachments";

const listCustomRequests = async (supabase) => {
    const { data, error } = await supabase
        .from("service_requests")
        .select(`
            id, request_number, user_id, service_id, title, description, requirements,
            attachment_path, estimated_budget_paise, quoted_price_paise, status,
            assigned_to, seller_notes, rejection_reason, submitted_at, quoted_at,
            completed_at, created_at, updated_at,
            services ( id, name )
        `)
        .order("submitted_at", { ascending: false })
        .limit(500);

    if (error) fail(error, "Unable to load custom requests");

    const profiles = await getProfilesByIds((data || []).map((request) => request.user_id));

    return (data || []).map((request) => ({
        ...request,
        customer: {
            name: profiles[request.user_id]?.full_name || "Customer",
            email: profiles[request.user_id]?.email || null,
            phone: profiles[request.user_id]?.phone || null
        }
    }));
};

// Allowed status changes for a custom request.
const REQUEST_TRANSITIONS = {
    submitted: ["under_review", "quoted", "rejected", "cancelled"],
    under_review: ["quoted", "rejected", "cancelled"],
    quoted: ["approved", "under_review", "rejected", "cancelled"],
    approved: ["in_progress", "cancelled"],
    in_progress: ["completed", "cancelled"],
    completed: [],
    rejected: ["under_review"],
    cancelled: []
};

const updateCustomRequest = async (supabase, userId, requestId, input) => {
    const { data: existing, error: readError } = await supabase
        .from("service_requests")
        .select("id, status, requirements")
        .eq("id", requestId)
        .maybeSingle();

    if (readError) fail(readError, "Unable to load custom request");
    requireRow(existing, "Custom request not found");

    const row = {};
    const now = new Date().toISOString();

    if (input.status !== undefined && input.status !== existing.status) {
        const allowed = REQUEST_TRANSITIONS[existing.status] || [];
        if (!allowed.includes(input.status)) {
            throw new ApiError(400, `A ${existing.status.replace(/_/g, " ")} request cannot be moved to ${input.status.replace(/_/g, " ")}.`);
        }

        row.status = input.status;
        if (input.status === "quoted") row.quoted_at = now;
        if (input.status === "completed") row.completed_at = now;
        if (input.status === "rejected" && !input.rejectionReason) {
            throw new ApiError(400, "Give a reason when rejecting a request.");
        }
    }

    if (input.quotation !== undefined) {
        const { printCostPaise = 0, materialCostPaise = 0, deliveryChargePaise = 0, validUntil = null } = input.quotation;
        row.quoted_price_paise = printCostPaise + materialCostPaise + deliveryChargePaise;
        row.requirements = {
            ...(existing.requirements || {}),
            quotation: { printCostPaise, materialCostPaise, deliveryChargePaise, validUntil }
        };

        if ((row.status || existing.status) === "quoted" && !row.quoted_at) row.quoted_at = now;
    }

    if (input.sellerNotes !== undefined) row.seller_notes = input.sellerNotes || null;
    if (input.rejectionReason !== undefined) row.rejection_reason = input.rejectionReason || null;

    if (Object.keys(row).length === 0) throw new ApiError(400, "No changes were provided");

    row.assigned_to = userId;

    const { data, error } = await supabase
        .from("service_requests")
        .update(row)
        .eq("id", requestId)
        .select("*");

    if (error) fail(error, "Unable to update custom request");

    return requireRow(data, "Custom request not found");
};

// Short-lived download link for one of the customer's uploaded files
// (fileIndex counts from 0; requests from the customise page can hold several).
const getRequestAttachmentUrl = async (supabase, requestId, fileIndex = 0) => {
    const { data, error } = await supabase
        .from("service_requests")
        .select("attachment_path, requirements")
        .eq("id", requestId)
        .maybeSingle();

    if (error) fail(error, "Unable to load custom request");
    const request = requireRow(data, "Custom request not found");

    const files = Array.isArray(request.requirements?.files) ? request.requirements.files : [];
    const index = Number.isInteger(fileIndex) && fileIndex >= 0 ? fileIndex : 0;
    const filePath = files.length ? files[index]?.path : index === 0 ? request.attachment_path : null;

    if (!filePath) throw new ApiError(404, "This request has no attached file");

    const { data: signed, error: signError } = await supabaseAdmin.storage
        .from(ATTACHMENT_BUCKET)
        .createSignedUrl(filePath, 300, { download: true });

    if (signError) fail(signError, "Unable to create a download link");

    return { url: signed.signedUrl, expiresInSeconds: 300 };
};

module.exports = {
    couponState,
    listCoupons,
    createCoupon,
    updateCoupon,
    listMessages,
    updateMessage,
    listReviews,
    updateReview,
    listCustomRequests,
    updateCustomRequest,
    getRequestAttachmentUrl,
    REQUEST_TRANSITIONS
};
