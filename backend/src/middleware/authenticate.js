const {
    supabaseAdmin,
    createSupabaseUserClient
} = require("../database/supabase");

const ApiError = require("../utils/ApiError");
const { getRequestToken } = require("../utils/session");

const authenticate = async (req, res, next) => {
    try {
        // The HttpOnly session cookie, or an explicit Bearer header.
        const token = getRequestToken(req);

        if (!token) {
            throw new ApiError(401, "Authentication token is required");
        }

        const {
            data: { user },
            error
        } = await supabaseAdmin.auth.getUser(token);

        if (error || !user) {
            throw new ApiError(401, "Invalid or expired authentication token");
        }

        req.user = {
            id: user.id,
            email: user.email
        };

        req.accessToken = token;
        req.supabase = createSupabaseUserClient(token);

        next();
    } catch (error) {
        next(error);
    }
};

module.exports = authenticate;
