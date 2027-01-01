const webpush = require("web-push");

const env = require("../config/env");
const { supabaseAdmin } = require("../database/supabase");
const ApiError = require("../utils/ApiError");

// ==========================================
// DEVICE NOTIFICATIONS (Web Push)
// Shows a notification on every phone and computer where the seller
// switched it on, also when the site is closed. The browser maker's push
// service (Google, Apple, Mozilla, Microsoft) delivers it; the content is
// encrypted for the device. Needs migration 048.
// ==========================================

const SEND_OPTIONS = { TTL: 24 * 60 * 60, urgency: "high", timeout: 10000 };

const fail = (error, message) => {
    console.error(`[PUSH] ${message}:`, error.code, error.message);
    throw new ApiError(500, message);
};

// The store's key pair is made once and kept: devices are tied to it.
let keys = null;

const readKeys = async () => {
    const { data, error } = await supabaseAdmin
        .from("push_keys")
        .select("public_key, private_key")
        .eq("id", 1)
        .maybeSingle();
    if (error) fail(error, "Device notifications are not ready on the server yet");
    return data && { publicKey: data.public_key, privateKey: data.private_key };
};

const loadKeys = async () => {
    if (keys) return keys;
    let found = await readKeys();

    if (!found) {
        const made = webpush.generateVAPIDKeys();
        // If two requests get here together the first one wins, so read it back.
        const { error } = await supabaseAdmin.from("push_keys").upsert(
            { id: 1, public_key: made.publicKey, private_key: made.privateKey },
            { onConflict: "id", ignoreDuplicates: true }
        );
        if (error) fail(error, "Device notifications are not ready on the server yet");
        found = await readKeys();
        if (!found) throw new ApiError(500, "Device notifications are not ready on the server yet");
    }

    keys = found;
    return keys;
};

const getPublicKey = async () => ({ key: (await loadKeys()).publicKey });

// One row per browser; signing in with another account moves it there.
const saveDevice = async (userId, { endpoint, keys: { p256dh, auth } }) => {
    const { error } = await supabaseAdmin
        .from("push_subscriptions")
        .upsert({ endpoint, user_id: userId, p256dh, auth }, { onConflict: "endpoint" });
    if (error) fail(error, "Unable to switch on notifications for this device");
    return { on: true };
};

const removeDevice = async (userId, endpoint) => {
    const { error } = await supabaseAdmin
        .from("push_subscriptions")
        .delete()
        .eq("user_id", userId)
        .eq("endpoint", endpoint);
    if (error) fail(error, "Unable to switch off notifications for this device");
    return { on: false };
};

// After a password change the other devices are signed out, so they stop
// getting notifications too. Never throws: the password is already changed.
const forgetDevices = async (userId) => {
    try {
        const { error } = await supabaseAdmin.from("push_subscriptions").delete().eq("user_id", userId);
        if (error) throw error;
    } catch (error) {
        console.error("[PUSH] Devices not removed:", error?.message);
    }
};

// Sends to every device of these users; returns how many accepted it.
const sendToDevices = async (userIds, { title, message, path }) => {
    const { data: devices, error } = await supabaseAdmin
        .from("push_subscriptions")
        .select("endpoint, p256dh, auth")
        .in("user_id", userIds);
    if (error) throw error;
    if (!devices?.length) return 0;

    const vapidDetails = {
        subject: env.FRONTEND_URL.startsWith("https://") ? env.FRONTEND_URL : "https://www.jpsmarttechlabs.com",
        ...(await loadKeys())
    };
    const payload = JSON.stringify({
        title: title.slice(0, 200),
        body: String(message).replace(/\n{2,}/g, "\n").slice(0, 600),
        path
    });

    const results = await Promise.allSettled(devices.map(({ endpoint, p256dh, auth }) =>
        webpush.sendNotification({ endpoint, keys: { p256dh, auth } }, payload, { ...SEND_OPTIONS, vapidDetails })
    ));

    // 404 and 410: the browser dropped it (switched off, app removed).
    const gone = [];
    results.forEach(({ reason }, index) => {
        if (!reason) return;
        if ([404, 410].includes(reason.statusCode)) gone.push(devices[index].endpoint);
        else console.error("[PUSH] Not delivered:", reason.statusCode || reason.message);
    });
    if (gone.length) await supabaseAdmin.from("push_subscriptions").delete().in("endpoint", gone);

    return results.filter(({ status }) => status === "fulfilled").length;
};

module.exports = { getPublicKey, saveDevice, removeDevice, forgetDevices, sendToDevices };
