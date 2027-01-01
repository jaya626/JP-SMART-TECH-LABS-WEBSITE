const { supabaseAdmin } = require("../../database/supabase");
const ApiError = require("../../utils/ApiError");
const { audienceSize, sendOffer } = require("../../services/customerNotifications");
const { couponState } = require("./seller.engagement.service");
const { fail, requireRow, isMissingTable } = require("./seller.helpers");

// ==========================================
// OFFER ANNOUNCEMENTS (migration 049)
// The seller announces one coupon or one home page offer to the customers,
// on the website and by email.
// ==========================================

const MIGRATION_MESSAGE = "Announcements need the latest database update (migration 049).";
// Guards against sending the same one twice by accident.
const REPEAT_MINUTES = 10;

const failed = (error, message) => {
    if (isMissingTable(error)) throw new ApiError(503, MIGRATION_MESSAGE);
    fail(error, message);
};

// The latest announcement of every coupon and offer, and who would get one.
const getOverview = async () => {
    const { data, error } = await supabaseAdmin
        .from("announcements")
        .select("reference_id, website_count, email_count, created_at")
        .order("created_at", { ascending: false })
        .limit(500);
    if (error) failed(error, "Unable to load announcements");

    const last = {};
    for (const { reference_id: id, ...row } of data || []) last[id] ||= row;
    return { last, audience: await audienceSize() };
};

const readOne = async (supabase, table, id, label) => {
    const { data, error } = await supabase.from(table).select("*").eq("id", id).maybeSingle();
    if (error) fail(error, `Unable to load the ${label}`);
    return requireRow(data, `This ${label} no longer exists`);
};

// Only something customers can use now may be announced.
const loadOffer = async (supabase, kind, id) => {
    if (kind === "coupon") {
        const coupon = await readOne(supabase, "coupons", id, "coupon");
        if (couponState(coupon) !== "active") {
            throw new ApiError(409, "Only an active coupon can be announced. Check its dates, limit and status first.");
        }
        return { path: "/shop", actionLabel: "Shop now" };
    }

    const banner = await readOne(supabase, "promo_banners", id, "offer");
    const now = Date.now();
    const live = banner.is_active
        && (!banner.starts_at || new Date(banner.starts_at) <= now)
        && (!banner.ends_at || new Date(banner.ends_at) > now);
    if (!live) throw new ApiError(409, "Only an offer that is live on the home page can be announced.");

    // Links to other sites open from the home page slide, not from our mail.
    const link = banner.link_url || "";
    return { path: /^\/(?!\/)/.test(link) ? link : "/", actionLabel: "See the offer" };
};

const announce = async (supabase, userId, { kind, id, title, message, channels }, apiUrl) => {
    if (!channels.web && !channels.email) throw new ApiError(400, "Choose Website, Mail or both");

    const offer = await loadOffer(supabase, kind, id);

    const since = new Date(Date.now() - REPEAT_MINUTES * 60000).toISOString();
    const { data: recent, error: recentError } = await supabaseAdmin
        .from("announcements").select("id").eq("reference_id", id).gte("created_at", since).limit(1);
    if (recentError) failed(recentError, "Unable to check earlier announcements");
    if (recent?.length) {
        throw new ApiError(409, `This was announced less than ${REPEAT_MINUTES} minutes ago. Please wait before sending it again.`);
    }

    // Recorded first, so a second click meanwhile is refused.
    const { data: saved, error } = await supabaseAdmin
        .from("announcements")
        .insert({ kind, reference_id: id, title, message, created_by: userId })
        .select("id, created_at")
        .single();
    if (error) failed(error, "Unable to save the announcement");

    const sent = await sendOffer(
        { ...offer, id: saved.id, title, message, referenceType: kind, referenceId: id },
        channels,
        apiUrl
    );

    const { error: countError } = await supabaseAdmin
        .from("announcements")
        .update({ website_count: sent.web, email_count: sent.email })
        .eq("id", saved.id);
    if (countError) console.error("[ANNOUNCE] Counts not saved:", countError.message);

    return { ...sent, created_at: saved.created_at };
};

module.exports = { getOverview, announce };
