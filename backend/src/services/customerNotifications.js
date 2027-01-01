const crypto = require("crypto");

const env = require("../config/env");
const { supabaseAdmin } = require("../database/supabase");
const ApiError = require("../utils/ApiError");
const { isEmailConfigured, sendOfferEmails } = require("./email.service");
const { createBell } = require("./notificationBell");

// ==========================================
// CUSTOMER NOTIFICATIONS
// Order updates are always sent. Offers go only to customers who have not
// switched them off, on the website and by email separately.
// ==========================================

const bell = createBell({
    order_placed: "orders",
    order_confirmed: "orders",
    order_processing: "orders",
    order_shipped: "orders",
    order_delivered: "orders",
    order_cancelled: "orders",
    refund_processed: "orders",
    service_request_updated: "requests",
    offer: "offers"
});

// One update in the customer's bell. Throws; callers log it.
const saveUpdate = async (userId, type, { title, message, referenceType, referenceId }) => {
    const { error } = await supabaseAdmin.from("notifications").insert({
        user_id: userId,
        notification_type: type,
        title,
        message,
        reference_type: referenceId ? referenceType : null,
        reference_id: referenceId || null
    });
    if (error) throw error;
};

const saveOrderUpdate = (userId, type, { orderId, ...update }) =>
    saveUpdate(userId, type, { ...update, referenceType: "order", referenceId: orderId });

// ------------------------------------------
// Offers: what the customer wants
// ------------------------------------------

const DEFAULTS = { offersEmail: true, offersWeb: true };
const toPreferences = (row) => (row ? { offersEmail: row.offers_email, offersWeb: row.offers_web } : DEFAULTS);

const fail = (error, message) => {
    console.error(`[CUSTOMER NOTIFY] ${message}:`, error.code, error.message);
    throw new ApiError(500, message);
};

const getPreferences = async (userId) => {
    const { data, error } = await supabaseAdmin
        .from("notification_preferences")
        .select("offers_email, offers_web")
        .eq("user_id", userId)
        .maybeSingle();
    if (error) fail(error, "Unable to load your notification choices");
    return toPreferences(data);
};

const savePreferences = async (userId, { offersEmail, offersWeb }) => {
    const row = { offers_email: offersEmail, offers_web: offersWeb };
    const { error } = await supabaseAdmin
        .from("notification_preferences")
        .upsert({ user_id: userId, ...row, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
    if (error) fail(error, "Unable to save your notification choices");
    return toPreferences(row);
};

// The link in offer emails works without signing in, so it carries a
// signature that only this server can make, and it can only stop emails.
const unsubscribeToken = (userId) => {
    const secret = crypto.createHmac("sha256", env.SUPABASE_SERVICE_ROLE_KEY || "development")
        .update("offer-email-unsubscribe")
        .digest();
    return crypto.createHmac("sha256", secret).update(userId).digest("base64url");
};

const unsubscribe = async (userId, token) => {
    const expected = Buffer.from(unsubscribeToken(String(userId)));
    const given = Buffer.from(String(token));
    if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) {
        throw new ApiError(400, "This unsubscribe link is not valid. Log in and use My Account > Notifications instead.");
    }

    const { error } = await supabaseAdmin
        .from("notification_preferences")
        .upsert(
            { user_id: userId, offers_email: false, updated_at: new Date().toISOString() },
            { onConflict: "user_id" }
        );
    if (error) fail(error, "Unable to unsubscribe right now. Please try again");
    return { unsubscribed: true };
};

// ------------------------------------------
// Offers: sending
// ------------------------------------------

const PAGE = 1000;
const readAll = async (table, build) => {
    const rows = [];
    for (let from = 0; ; from += PAGE) {
        const { data, error } = await build(supabaseAdmin.from(table)).range(from, from + PAGE - 1);
        if (error) fail(error, "Unable to read the customer list");
        rows.push(...data);
        if (data.length < PAGE) return rows;
    }
};

// Stops when the choices can't be read, so nobody who said no gets an offer.
const loadAudience = async () => {
    const [customers, choices] = await Promise.all([
        readAll("profiles", (table) => table
            .select("id, full_name, email").eq("role", "customer").eq("is_active", true).order("id")),
        readAll("notification_preferences", (table) => table
            .select("user_id, offers_email, offers_web").order("user_id"))
    ]);
    const choiceOf = new Map(choices.map((row) => [row.user_id, toPreferences(row)]));
    const wants = (key) => customers.filter(({ id }) => (choiceOf.get(id) || DEFAULTS)[key]);

    return { web: wants("offersWeb"), email: wants("offersEmail").filter(({ email }) => email) };
};

const audienceSize = async () => {
    const { web, email } = await loadAudience();
    return { web: web.length, email: isEmailConfigured() ? email.length : 0, emailReady: isEmailConfigured() };
};

// offer: { id, title, message, actionLabel, path, referenceType, referenceId }
// apiUrl: this API's public address, for one-click unsubscribe.
const sendOffer = async (offer, channels, apiUrl) => {
    const audience = await loadAudience();
    const result = { web: 0, email: 0, emailFailed: 0 };

    if (channels.web) {
        for (let start = 0; start < audience.web.length; start += 500) {
            const people = audience.web.slice(start, start + 500);
            const { error } = await supabaseAdmin.from("notifications").insert(people.map(({ id }) => ({
                user_id: id,
                notification_type: "offer",
                title: offer.title,
                message: offer.message,
                reference_type: offer.referenceType,
                reference_id: offer.referenceId,
                metadata: { path: offer.path }
            })));
            if (error) {
                // Nobody has it yet: say so. Later on, keep what was sent.
                if (!result.web) fail(error, "Unable to send the announcement");
                console.error("[CUSTOMER NOTIFY] Offer not saved:", error.message);
                break;
            }
            result.web += people.length;
        }
    }

    if (channels.email && isEmailConfigured()) {
        result.email = await sendOfferEmails(offer, audience.email.map(({ id, full_name: fullName, email }) => {
            const query = `u=${id}&t=${unsubscribeToken(id)}`;
            return {
                to: email,
                fullName,
                unsubscribePath: `/unsubscribe?${query}`,
                oneClickUrl: `${apiUrl}/notifications/unsubscribe?${query}`
            };
        }));
        result.emailFailed = audience.email.length - result.email;
    }

    return result;
};

module.exports = {
    listNotifications: bell.listNotifications,
    markRead: bell.markRead,
    saveUpdate,
    saveOrderUpdate,
    getPreferences,
    savePreferences,
    unsubscribeToken,
    unsubscribe,
    audienceSize,
    sendOffer
};
