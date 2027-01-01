const { supabaseAdmin } = require("../../database/supabase");
const { ordersOfRequests } = require("../services/requestOrders");
const ApiError = require("../../utils/ApiError");
const { fail, requireRow, getProfilesByIds, customerName } = require("./seller.helpers");
const { withMediaUrls } = require("../products/review-media");
const { describeRequest } = require("../contact/contact.service");
const quotations = require("./seller.quotation.service");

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
        firstOrderOnly: "first_order_only",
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

const COUPON_USED = "This coupon has been used on an order, so it cannot be deleted. Deactivate it instead.";

// Only an unused coupon can be deleted: orders keep a record of the coupon.
const deleteCoupon = async (supabase, couponId) => {
    const { data: existing, error: readError } = await supabase
        .from("coupons")
        .select("id, usage_count")
        .eq("id", couponId)
        .maybeSingle();

    if (readError) fail(readError, "Unable to load coupon");
    requireRow(existing, "Coupon not found");
    if (existing.usage_count > 0) throw new ApiError(409, COUPON_USED);

    const { data, error } = await supabase
        .from("coupons")
        .delete()
        .eq("id", couponId)
        .select("id");

    if (error?.code === "23503") throw new ApiError(409, COUPON_USED);
    if (error) fail(error, "Unable to delete coupon");
    // The coupon exists but the database did not allow the delete.
    if (!data || data.length === 0) {
        throw new ApiError(503, "Deleting coupons needs the latest database update (migration 044).");
    }

    return { id: couponId, deleted: true };
};

// ==========================================
// INBOX (contact form messages)
// ==========================================

const loadMessages = async (supabase) => {
    const { data, error } = await supabase
        .from("contact_messages")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(500);

    if (error) fail(error, "Unable to load messages");
    return data || [];
};

// Quote and bulk requests sent before requests were copied to the inbox
// (or whose copy failed) get their inbox message now, dated when they were
// sent, so the inbox really holds every enquiry. A request counts as filed
// when a message links to it, or (before migration 038) when the same
// customer has a message whose subject ends with the request's title.
const fileMissingRequests = async (messages) => {
    const since = new Date(Date.now() - 180 * 24 * 60 * 60 * 1000).toISOString();
    const { data: requests, error } = await supabaseAdmin
        .from("service_requests")
        .select("id, request_number, user_id, title, description, requirements, submitted_at, created_at")
        .gte("created_at", since)
        .limit(200);

    if (error || !requests?.length) return 0;

    // The inbox shows the latest 500 messages, so look the links up in the
    // whole table: an old request must not be added again.
    const { data: links, error: linkError } = await supabaseAdmin
        .from("contact_messages")
        .select("service_request_id")
        .in("service_request_id", requests.map((request) => request.id));

    if (linkError && !["PGRST204", "42703"].includes(linkError.code)) return 0;
    const linked = new Set((links || []).map((row) => row.service_request_id));

    const filed = (request) => linked.has(request.id) || messages.some((message) =>
        message.service_request_id === request.id ||
        (message.user_id === request.user_id && String(message.subject || "").endsWith(`: ${request.title}`.slice(0, 200)))
    );

    const missing = requests.filter((request) => !filed(request));
    if (!missing.length) return 0;

    const profiles = await getProfilesByIds(missing.map((request) => request.user_id));
    let added = 0;

    for (const request of missing) {
        const profile = profiles[request.user_id];
        if (!profile?.email) continue;

        const input = { ...(request.requirements || {}), description: request.description };
        const isBulk = input.service === "bulk-order";
        const row = {
            name: customerName(profile, input.bulk?.companyName).slice(0, 120),
            email: profile.email.toLowerCase(),
            phone: profile.phone || null,
            subject: `${isBulk ? "Bulk order" : "Quote request"}: ${request.title}`.slice(0, 200),
            message: describeRequest(request, { ...input, ...(input.bulk || {}) }, isBulk),
            user_id: request.user_id,
            created_at: request.submitted_at || request.created_at
        };

        let { error: insertError } = await supabaseAdmin
            .from("contact_messages")
            .insert({ ...row, source: isBulk ? "bulk" : "quote", service_request_id: request.id });

        if (insertError && ["PGRST204", "42703"].includes(insertError.code)) {
            ({ error: insertError } = await supabaseAdmin.from("contact_messages").insert(row));
        }

        // 23505: another request filed it a moment ago.
        if (insertError?.code === "23505") continue;
        if (insertError) console.error("[INBOX] Request not filed:", insertError.code, insertError.message);
        else added += 1;
    }

    return added;
};

const listMessages = async (supabase) => {
    const messages = await loadMessages(supabase);
    const added = await fileMissingRequests(messages).catch((error) => {
        console.error("[INBOX] Back-filling requests failed:", error?.message);
        return 0;
    });
    return added ? loadMessages(supabase) : messages;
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
            name: customerName(profiles[review.user_id]),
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

    const [profiles, orders] = await Promise.all([
        getProfilesByIds((data || []).map((request) => request.user_id)),
        ordersOfRequests(supabase, (data || []).map((request) => request.id))
    ]);

    return (data || []).map((request) => ({
        ...request,
        order: orders[request.id] || null,
        customer: {
            name: customerName(profiles[request.user_id]),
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
    if (input.quotation !== undefined) return quotations.send(supabase, userId, requestId, input.quotation);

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
        if (input.status === "quoted") {
            throw new ApiError(400, "Write the quotation first.");
        }
        if (!allowed.includes(input.status)) {
            throw new ApiError(400, `A ${existing.status.replace(/_/g, " ")} request cannot be moved to ${input.status.replace(/_/g, " ")}.`);
        }

        // The order of an accepted quotation moves its request along.
        const order = (await ordersOfRequests(supabase, [requestId]))[requestId];
        if (order) throw new ApiError(400, `This request became order ${order.order_number}. Update that order instead.`);

        row.status = input.status;
        if (input.status === "completed") row.completed_at = now;
        if (input.status === "rejected" && !input.rejectionReason) {
            throw new ApiError(400, "Give a reason when rejecting a request.");
        }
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
    deleteCoupon,
    listMessages,
    updateMessage,
    listReviews,
    updateReview,
    listCustomRequests,
    updateCustomRequest,
    getRequestAttachmentUrl,
    REQUEST_TRANSITIONS
};
