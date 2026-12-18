const { supabaseAdmin } = require("../../database/supabase");
const ApiError = require("../../utils/ApiError");

// Logs the database error in development and throws a safe API error.
const fail = (error, message, status = 500) => {
    if (process.env.NODE_ENV !== "production" && error) {
        console.error(`[SELLER] ${message}:`, error.code, error.message);
    }

    if (error?.code === "23505") {
        throw new ApiError(409, `${message}: a record with the same value already exists`);
    }

    if (error?.code === "23514") {
        throw new ApiError(400, `${message}: a value is outside the allowed range`);
    }

    // Missing table or permission: the seller database update (migration 033)
    // has not been applied yet.
    if (["42501", "42P01", "PGRST205"].includes(error?.code)) {
        throw new ApiError(503, `${message}: this feature needs the latest database update (migration 033).`);
    }

    throw new ApiError(status, message);
};

// True when a table does not exist yet (migration not applied).
const isMissingTable = (error) => ["42P01", "PGRST205"].includes(error?.code);

// Throws when a write affected no row (missing, or hidden by RLS).
const requireRow = (data, message = "Record not found") => {
    if (!data || (Array.isArray(data) && data.length === 0)) {
        throw new ApiError(404, message);
    }

    return Array.isArray(data) ? data[0] : data;
};

// Customer names and emails. Staff cannot read other profiles through
// RLS, so these are looked up with the service role (read-only, limited columns).
const getProfilesByIds = async (ids) => {
    const unique = [...new Set((ids || []).filter(Boolean))];

    if (unique.length === 0) return {};

    const { data, error } = await supabaseAdmin
        .from("profiles")
        .select("id, full_name, email, phone")
        .in("id", unique);

    if (error) fail(error, "Unable to load customer details");

    return Object.fromEntries((data || []).map((profile) => [profile.id, profile]));
};

// A customer's name for seller pages: profile name, else the start of their email.
const customerName = (profile, fallback = "") =>
    profile?.full_name?.trim() || fallback?.trim?.() || profile?.email?.split("@")[0] || "Customer";

const slugify = (value) =>
    String(value || "")
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 120);

// Postgres "LIKE" search text without PostgREST filter syntax characters.
const cleanSearch = (value) =>
    String(value || "").trim().replace(/[,%()*"\\]/g, "").slice(0, 100);

module.exports = {
    isMissingTable,
    fail,
    requireRow,
    getProfilesByIds,
    customerName,
    slugify,
    cleanSearch
};
