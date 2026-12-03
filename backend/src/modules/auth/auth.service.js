
const {
    supabaseAdmin,
    createSupabaseAuthClient
} = require("../../database/supabase");

const ApiError = require("../../utils/ApiError");

// ==========================================
// GET TRUSTED USER PROFILE
// ==========================================

const getProfileById = async (userId) => {
    const { data: profile, error } = await supabaseAdmin
        .from("profiles")
        .select("id, full_name, email, phone, role, avatar_url, is_active")
        .eq("id", userId)
        .maybeSingle();

    if (error) {
        if (process.env.NODE_ENV !== "production") {
            console.error("[AUTH PROFILE ERROR]:", {
                message: error.message,
                code: error.code,
                details: error.details,
                hint: error.hint
            });
        }

        throw new ApiError(500, "Unable to retrieve user profile");
    }

    if (!profile || !profile.is_active) {
        throw new ApiError(403, "Account is inactive or unavailable");
    }

    return profile;
};

// ==========================================
// CUSTOMER REGISTRATION
// ==========================================

const registerCustomer = async ({
    fullName,
    email,
    phone,
    password
}) => {
    const authClient = createSupabaseAuthClient();

    const { data, error } = await authClient.auth.signUp({
        email,
        password,
        options: {
            data: {
                full_name: fullName,
                phone
            }
        }
    });

    if (error) {
        if (process.env.NODE_ENV !== "production") {
            console.error("[AUTH REGISTER ERROR]:", error.message);
        }

        throw new ApiError(400, "Customer registration failed");
    }

    if (!data.user) {
        if (process.env.NODE_ENV !== "production") {
            console.error("[AUTH REGISTER ERROR]: Supabase returned no user");
        }

        throw new ApiError(400, "Customer registration failed");
    }

    // Update trusted profile using the admin client.
    // The database trigger creates the profile automatically.
    const { error: profileError } = await supabaseAdmin
        .from("profiles")
        .update({
            full_name: fullName,
            email,
            phone
        })
        .eq("id", data.user.id);

    if (profileError) {
        if (process.env.NODE_ENV !== "production") {
            console.error("[AUTH PROFILE UPDATE ERROR]:", {
                message: profileError.message,
                code: profileError.code,
                details: profileError.details,
                hint: profileError.hint
            });
        }

        throw new ApiError(
            500,
            "Unable to complete customer profile setup"
        );
    }

    return {
        user: {
            id: data.user.id,
            email: data.user.email
        },
        session: data.session,
        message: data.session
            ? "Registration successful"
            : "Registration successful. Please verify your email."
    };
};

// ==========================================
// CUSTOMER / SELLER LOGIN
// ==========================================

const loginCustomer = async ({
    email,
    password,
    expectedRole = "customer"
}) => {
    if (!["customer", "seller"].includes(expectedRole)) {
        throw new ApiError(400, "Invalid account type");
    }

    const authClient = createSupabaseAuthClient();

    const { data, error } =
        await authClient.auth.signInWithPassword({
            email,
            password
        });

    if (error || !data.user || !data.session) {
        throw new ApiError(401, "Invalid email or password");
    }

    let profile;

    try {
        profile = await getProfileById(data.user.id);
    } catch (profileError) {
        await supabaseAdmin.auth.admin.signOut(
            data.session.access_token,
            "local"
        );

        throw profileError;
    }

    if (profile.role !== expectedRole) {
        await supabaseAdmin.auth.admin.signOut(
            data.session.access_token,
            "local"
        );

        throw new ApiError(
            403,
            "This account cannot access the selected login portal"
        );
    }

    return {
        user: {
            id: data.user.id,
            email: data.user.email
        },
        profile,
        session: data.session
    };
};

// ==========================================
// LOGOUT CURRENT SESSION
// ==========================================

const logoutCustomer = async (accessToken) => {
    if (!accessToken) {
        throw new ApiError(401, "Authentication token is required");
    }

    const { error } = await supabaseAdmin.auth.admin.signOut(
        accessToken,
        "local"
    );

    if (error) {
        throw new ApiError(500, "Unable to sign out");
    }

    return {
        message: "Logout successful"
    };
};

// ==========================================
// GET CURRENT USER PROFILE
// ==========================================

const getCurrentCustomer = async (userId) => {
    return getProfileById(userId);
};

// ==========================================
// REFRESH USER SESSION
// ==========================================

const refreshCustomerSession = async (refreshToken) => {
    if (!refreshToken) {
        throw new ApiError(400, "Refresh token is required");
    }

    const authClient = createSupabaseAuthClient();

    const { data, error } = await authClient.auth.refreshSession({
        refresh_token: refreshToken
    });

    if (error || !data.user || !data.session) {
        throw new ApiError(401, "Invalid or expired refresh token");
    }

    let profile;

    try {
        profile = await getProfileById(data.user.id);
    } catch (profileError) {
        await supabaseAdmin.auth.admin.signOut(
            data.session.access_token,
            "local"
        );

        throw profileError;
    }

    if (!["customer", "seller", "admin"].includes(profile.role)) {
        await supabaseAdmin.auth.admin.signOut(
            data.session.access_token,
            "local"
        );

        throw new ApiError(403, "Invalid account role");
    }

    return {
        user: {
            id: data.user.id,
            email: data.user.email
        },
        profile,
        session: data.session
    };
};

// ==========================================
// EXPORT SERVICE
// ==========================================

module.exports = {
    registerCustomer,
    loginCustomer,
    logoutCustomer,
    getCurrentCustomer,
    refreshCustomerSession
};
