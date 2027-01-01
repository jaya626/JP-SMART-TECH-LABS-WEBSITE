
const { supabaseAdmin } = require("../database/supabase");
const ApiError = require("../utils/ApiError");
const { rememberProfile } = require("../utils/sessionCache");

const loadProfile = async (userId) => {
    const { data: profile, error } = await supabaseAdmin
        .from("profiles")
        .select("role, is_active")
        .eq("id", userId)
        .maybeSingle();

    if (error) {
        throw new ApiError(500, "Unable to verify user permissions");
    }

    return profile;
};

// ==========================================
// ROLE-BASED AUTHORIZATION MIDDLEWARE
// ==========================================

const authorize = (...allowedRoles) => {
    return async (req, res, next) => {
        try {
            // Authentication must run before authorization
            if (!req.user || !req.user.id) {
                throw new ApiError(401, "Authentication required");
            }

            // Trusted role information from the database. A customer's page
            // views may use a recent answer; everything else asks again.
            const recentIsFine =
                allowedRoles.includes("customer") && (req.method === "GET" || req.method === "HEAD");
            const profile = recentIsFine
                ? await rememberProfile(req.user.id, () => loadProfile(req.user.id))
                : await loadProfile(req.user.id);

            if (!profile || !profile.is_active) {
                throw new ApiError(403, "Your account is inactive or unavailable");
            }

            // Check whether the user's role is permitted
            if (!allowedRoles.includes(profile.role)) {
                throw new ApiError(403, "You do not have permission to access this resource");
            }

            // Attach trusted role to request
            req.user.role = profile.role;

            next();

        } catch (error) {
            next(error);
        }
    };
};

module.exports = authorize;
