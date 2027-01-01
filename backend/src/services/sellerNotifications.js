const { supabaseAdmin } = require("../database/supabase");
const ApiError = require("../utils/ApiError");
const { isEmailConfigured, sendNotificationEmail } = require("./email.service");
const { isWhatsAppConfigured, normalizeWhatsAppNumber, sendWhatsAppAlert } = require("./whatsapp.service");
const { isTelegramConfigured, getBotUsername, sendTelegramAlert } = require("./telegram.service");

// ==========================================
// SELLER NOTIFICATIONS
// Tells the store about orders, inbox messages, stock and custom studio
// requests on the website (bell), by email, Telegram and WhatsApp. The seller
// chooses where each kind goes in Settings > Notifications.
// ==========================================

const CATEGORIES = {
    orders: { type: "seller_orders", actionLabel: "Open orders", actionPath: "/seller/orders" },
    inbox: { type: "seller_inbox", actionLabel: "Open inbox", actionPath: "/seller/inbox" },
    inventory: { type: "seller_inventory", actionLabel: "Open inventory", actionPath: "/seller/inventory" },
    custom: { type: "seller_custom", actionLabel: "Open Custom Studio", actionPath: "/seller/custom-studio" }
};
const CHANNELS = ["web", "email", "telegram", "whatsapp"];

// The connected Telegram chat, or null.
const telegramChat = (value) =>
    /^-?\d{1,20}$/.test(value?.chatId ?? "")
        ? { chatId: String(value.chatId), name: String(value.name || "Telegram").slice(0, 100) }
        : null;

// Everything is on until the seller changes it; Telegram also needs a
// connected chat and WhatsApp a number.
const normalizeSettings = (value) => ({
    whatsappNumber: typeof value?.whatsappNumber === "string" ? value.whatsappNumber : "",
    telegram: telegramChat(value?.telegram),
    channels: Object.fromEntries(Object.keys(CATEGORIES).map((category) => [
        category,
        Object.fromEntries(CHANNELS.map((channel) => [channel, value?.channels?.[category]?.[channel] !== false]))
    ]))
});

const sanitizeSettings = (input) => {
    const whatsappNumber = normalizeWhatsAppNumber(input?.whatsappNumber);
    if (whatsappNumber === null) {
        throw new ApiError(400, "Enter a valid WhatsApp number, for example 98765 43210 or +91 98765 43210");
    }
    return { ...normalizeSettings(input), whatsappNumber };
};

const loadSettings = async () => {
    const { data, error } = await supabaseAdmin
        .from("store_settings")
        .select("value")
        .eq("key", "notifications")
        .maybeSingle();

    if (error) console.error("[SELLER NOTIFY] Settings not read:", error.message);
    return normalizeSettings(data?.value);
};

const loadStaff = async () => {
    const { data, error } = await supabaseAdmin
        .from("profiles")
        .select("id, full_name, email")
        .in("role", ["seller", "admin"])
        .eq("is_active", true);

    if (error) throw error;
    return data || [];
};

const saveForWebsite = async (staff, type, { title, message, referenceType, referenceId }) => {
    // No .select(): the API may only add notifications, not read them.
    const { error } = await supabaseAdmin.from("notifications").insert(
        staff.map((person) => ({
            user_id: person.id,
            notification_type: type,
            title: title.slice(0, 200),
            message,
            reference_type: referenceId ? referenceType : null,
            reference_id: referenceId || null
        }))
    );
    if (error) throw error;
};

// Sends one notification everywhere the seller wants it. Never throws and
// is called without awaiting: a delivery problem must not fail the order or
// message behind it, and one channel failing does not stop the others.
const notifySellers = async (category, notification) => {
    try {
        const { type, actionLabel, actionPath } = CATEGORIES[category];
        const [settings, staff] = await Promise.all([loadSettings(), loadStaff()]);
        const wants = settings.channels[category];
        const { title, heading, message } = notification;
        const jobs = [];

        if (wants.web && staff.length) {
            jobs.push(["website", saveForWebsite(staff, type, notification)]);
        }

        if (wants.email && isEmailConfigured()) {
            for (const person of staff.filter(({ email }) => email)) {
                jobs.push(["email", sendNotificationEmail({
                    to: person.email,
                    fullName: person.full_name,
                    subject: title,
                    heading: heading || title,
                    message,
                    actionLabel,
                    actionPath
                })]);
            }
        }

        if (wants.whatsapp && settings.whatsappNumber && isWhatsAppConfigured()) {
            jobs.push(["whatsapp", sendWhatsAppAlert({ to: settings.whatsappNumber, title, message })]);
        }

        if (wants.telegram && settings.telegram && isTelegramConfigured()) {
            const { chatId } = settings.telegram;
            jobs.push(["telegram", sendTelegramAlert({ chatId, title, message, actionLabel, actionPath })]);
        }

        const results = await Promise.allSettled(jobs.map(([, job]) => job));
        results.forEach((result, index) => {
            if (result.status === "rejected") {
                console.error(`[SELLER NOTIFY] ${category} not sent by ${jobs[index][0]}:`, result.reason?.message);
            }
        });
    } catch (error) {
        console.error(`[SELLER NOTIFY] ${category} not sent:`, error?.message);
    }
};

// ------------------------------------------
// Stock
// ------------------------------------------

// Only the change that reaches the limit (or zero) is reported, so a
// product that stays low doesn't send a message with every order.
const stockAlert = ({ name, before, after, threshold }) => {
    if (after <= 0 && before > 0) return { name, text: `${name} is out of stock` };
    if (after <= threshold && before > threshold) return { name, text: `${name}: only ${after} left` };
    return null;
};

// changes: [{ productId, name, before, after, threshold }] in units for sale.
const notifyStockChanges = async (changes) => {
    const alerts = changes
        .map((change) => ({ ...stockAlert(change), productId: change.productId }))
        .filter((alert) => alert.text);
    if (!alerts.length) return;

    await notifySellers("inventory", {
        title: alerts.length === 1 ? `Low stock: ${alerts[0].name}` : `Low stock: ${alerts.length} products`,
        message: alerts.map((alert) => alert.text).join("\n"),
        referenceType: "product",
        referenceId: alerts.length === 1 ? alerts[0].productId : null
    });
};

// An order reserves its stock when it is placed, so the units for sale
// before it are today's plus what it took.
const notifyStockAfterOrder = async (orderId) => {
    if (!orderId) return;

    try {
        const { data: items, error } = await supabaseAdmin
            .from("order_items")
            .select("product_id, product_name, quantity")
            .eq("order_id", orderId);
        if (error) throw error;

        const ordered = new Map();
        for (const item of (items || []).filter(({ product_id: id }) => id)) {
            const line = ordered.get(item.product_id) || { name: item.product_name, quantity: 0 };
            line.quantity += item.quantity;
            ordered.set(item.product_id, line);
        }
        if (!ordered.size) return;

        const { data: stock, error: stockError } = await supabaseAdmin
            .from("inventory")
            .select("product_id, quantity_on_hand, quantity_reserved, low_stock_threshold")
            .in("product_id", [...ordered.keys()])
            .eq("track_inventory", true);
        if (stockError) throw stockError;

        await notifyStockChanges((stock || []).map((row) => {
            const { name, quantity } = ordered.get(row.product_id);
            const after = row.quantity_on_hand - row.quantity_reserved;
            return { productId: row.product_id, name, before: after + quantity, after, threshold: row.low_stock_threshold };
        }));
    } catch (error) {
        console.error("[SELLER NOTIFY] Stock not checked:", error?.message);
    }
};

// ------------------------------------------
// The signed-in seller's bell
// ------------------------------------------

const SELLER_TYPES = Object.values(CATEGORIES).map(({ type }) => type);
const CATEGORY_OF = Object.fromEntries(Object.entries(CATEGORIES).map(([category, { type }]) => [type, category]));
const LIST_LIMIT = 30;

const bellFail = (error, message) => {
    console.error(`[SELLER NOTIFY] ${message}:`, error.code, error.message);
    throw new ApiError(500, message);
};

const listNotifications = async (supabase, userId) => {
    const mine = (columns, options) => supabase
        .from("notifications")
        .select(columns, options)
        .eq("user_id", userId)
        .in("notification_type", SELLER_TYPES);

    const [list, unread] = await Promise.all([
        mine("id, notification_type, title, message, is_read, created_at")
            .order("created_at", { ascending: false })
            .limit(LIST_LIMIT),
        mine("id", { count: "exact", head: true }).eq("is_read", false)
    ]);

    if (list.error) bellFail(list.error, "Unable to load notifications");
    if (unread.error) bellFail(unread.error, "Unable to load notifications");

    return {
        unread: unread.count || 0,
        items: (list.data || []).map(({ notification_type: type, ...item }) => ({
            ...item,
            category: CATEGORY_OF[type]
        }))
    };
};

// One notification, or all of them when no id is given.
const markRead = async (supabase, userId, id) => {
    let query = supabase
        .from("notifications")
        .update({ is_read: true, read_at: new Date().toISOString() })
        .eq("user_id", userId)
        .in("notification_type", SELLER_TYPES)
        .eq("is_read", false);
    if (id) query = query.eq("id", id);

    const { error } = await query;
    if (error) bellFail(error, "Unable to update notifications");
    return { read: true };
};

// Which channels the server can send through (Settings > Notifications).
// telegramBot is the bot's username, for the link that connects a chat.
const channelStatus = async () => ({
    web: true,
    email: isEmailConfigured(),
    telegram: isTelegramConfigured(),
    telegramBot: await getBotUsername(),
    whatsapp: isWhatsAppConfigured()
});

const TEST_MESSAGE = {
    title: "Test notification",
    message: "Your store notifications are working."
};

const sendTest = async (user, channel) => {
    if (channel === "email") {
        if (!isEmailConfigured()) throw new ApiError(503, "Email is not set up on the server yet");
        await sendNotificationEmail({
            to: user.email,
            subject: TEST_MESSAGE.title,
            heading: TEST_MESSAGE.title,
            message: TEST_MESSAGE.message
        });
        return { sentTo: user.email };
    }

    const { whatsappNumber, telegram } = await loadSettings();

    if (channel === "telegram") {
        if (!telegram) throw new ApiError(400, "Connect your Telegram first");
        await sendTelegramAlert({ chatId: telegram.chatId, ...TEST_MESSAGE });
        return { sentTo: `${telegram.name} on Telegram` };
    }

    if (!whatsappNumber) throw new ApiError(400, "Save your WhatsApp number first");
    await sendWhatsAppAlert({ to: whatsappNumber, ...TEST_MESSAGE });
    return { sentTo: whatsappNumber };
};

module.exports = {
    normalizeSettings,
    sanitizeSettings,
    notifySellers,
    notifyStockChanges,
    notifyStockAfterOrder,
    listNotifications,
    markRead,
    channelStatus,
    sendTest
};
