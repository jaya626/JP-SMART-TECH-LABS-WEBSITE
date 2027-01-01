const {
    supabaseAdmin,
    createSupabaseUserClient
} = require("../database/supabase");

const ApiError = require("../utils/ApiError");
const { getRequestToken } = require("../utils/session");
const { rememberUser } = require("../utils/sessionCache");

// Asks Supabase who this token belongs to.
const loadUser = async (token) => {
    const { data, error } = await supabaseAdmin.auth.getUser(token);
    const user = data?.user;

    // Supabase being unreachable or busy says nothing about the sign-in, so
    // the customer must not be told it has expired.
    if (error && (error.name === "AuthRetryableFetchError" || error.status === 429 || error.status >= 500)) {
        throw new ApiError(503, "Unable to check your sign-in right now. Please try again.");
    }

    if (error || !user) {
        throw new ApiError(401, "Invalid or expired authentication token");
    }

    return { id: user.id, email: user.email };
};

const isPageView = (req) => req.method === "GET" || req.method === "HEAD";

const authenticate = async (req, res, next) => {
    try {
        // The HttpOnly session cookie, or an explicit Bearer header.
        const token = getRequestToken(req);

        if (!token) {
            throw new ApiError(401, "Authentication token is required");
        }

        // Page views may use a recent check; every change is checked again.
        const user = isPageView(req)
            ? await rememberUser(token, () => loadUser(token))
            : await loadUser(token);

        req.user = { ...user };

        req.accessToken = token;
        req.supabase = createSupabaseUserClient(token);

        next();
    } catch (error) {
        next(error);
    }
};

module.exports = authenticate;
