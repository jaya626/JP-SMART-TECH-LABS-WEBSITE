const ApiError = require("../utils/ApiError");

// ==========================================
// THE BELL
// The signed-in person's website notifications. Reads and marks them with
// their own Supabase client, so the database only ever shows their own.
// ==========================================

const LIST_LIMIT = 30;

const fail = (error, message) => {
    console.error(`[BELL] ${message}:`, error.code, error.message);
    throw new ApiError(500, message);
};

// categoryOf: notification type -> the category the page shows.
const createBell = (categoryOf) => {
    const types = Object.keys(categoryOf);

    const listNotifications = async (supabase, userId) => {
        const mine = (columns, options) => supabase
            .from("notifications")
            .select(columns, options)
            .eq("user_id", userId)
            .in("notification_type", types);

        const [list, unread] = await Promise.all([
            mine("id, notification_type, title, message, metadata, is_read, created_at")
                .order("created_at", { ascending: false })
                .limit(LIST_LIMIT),
            mine("id", { count: "exact", head: true }).eq("is_read", false)
        ]);

        if (list.error) fail(list.error, "Unable to load notifications");
        if (unread.error) fail(unread.error, "Unable to load notifications");

        return {
            unread: unread.count || 0,
            items: (list.data || []).map(({ notification_type: type, metadata, ...item }) => ({
                ...item,
                category: categoryOf[type],
                path: metadata?.path || null
            }))
        };
    };

    // One notification, or all of them when no id is given.
    const markRead = async (supabase, userId, id) => {
        let query = supabase
            .from("notifications")
            .update({ is_read: true, read_at: new Date().toISOString() })
            .eq("user_id", userId)
            .in("notification_type", types)
            .eq("is_read", false);
        if (id) query = query.eq("id", id);

        const { error } = await query;
        if (error) fail(error, "Unable to update notifications");
        return { read: true };
    };

    return { listNotifications, markRead };
};

module.exports = { createBell };
