const {
    supabaseAdmin,
    createSupabaseUserClient
} = require("../database/supabase");

const ApiError = require("../utils/ApiError");

const authenticate = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith("Bearer ")) {
            throw new ApiError(401, "Authentication token is required");
        }

        const token = authHeader.substring(7).trim();

        if (!token) {
            throw new ApiError(401, "Authentication token is missing");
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
