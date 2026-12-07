
const {
    supabaseAdmin,
    createSupabaseAuthClient
} = require("../../database/supabase");

const ApiError = require("../../utils/ApiError");
const env = require("../../config/env");

// A recovery session must be used within this window to reset a password.
const RECOVERY_WINDOW_SECONDS = 60 * 60;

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
            console.error("[AUTH REGISTER ERROR]:", error.code, error.message);
        }

        if (error.code === "user_already_exists" || error.code === "email_exists") {
            throw new ApiError(
                409,
                "An account with this email already exists. Please log in instead."
            );
        }

        if (error.code === "weak_password") {
            throw new ApiError(
                400,
                "Please choose a stronger password."
            );
        }

        if (
            error.code === "over_email_send_rate_limit" ||
            error.code === "over_request_rate_limit"
        ) {
            throw new ApiError(
                429,
                "Too many registration attempts. Please try again later."
            );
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

    // Supabase only reports an unconfirmed email after the password matched.
    if (error?.code === "email_not_confirmed") {
        throw new ApiError(
            403,
            "Please verify your email address before logging in. Check your inbox for the confirmation link."
        );
    }

    if (error?.code === "over_request_rate_limit") {
        throw new ApiError(
            429,
            "Too many login attempts. Please try again later."
        );
    }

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
// REQUEST PASSWORD RESET EMAIL
// ==========================================

const requestPasswordReset = async (email) => {
    const authClient = createSupabaseAuthClient();

    const { error } = await authClient.auth.resetPasswordForEmail(email, {
        redirectTo: `${env.FRONTEND_URL.replace(/\/$/, "")}/reset-password`
    });

    if (error) {
        if (process.env.NODE_ENV !== "production") {
            console.error("[AUTH PASSWORD RESET EMAIL ERROR]:", error.code, error.message);
        }

        if (
            error.code === "over_email_send_rate_limit" ||
            error.code === "over_request_rate_limit"
        ) {
            throw new ApiError(
                429,
                "Too many reset requests. Please wait a few minutes and try again."
            );
        }
    }

    // Same response whether or not the email exists (prevents account enumeration).
    return {
        message:
            "If an account exists for this email, a password reset link has been sent."
    };
};

// ==========================================
// RESET PASSWORD WITH A RECOVERY SESSION
// ==========================================

const decodeJwtPayload = (token) => {
    try {
        const payload = token.split(".")[1];
        return JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    } catch {
        return null;
    }
};

const isRecentRecoverySession = (claims) => {
    const now = Math.floor(Date.now() / 1000);

    return Array.isArray(claims?.amr) && claims.amr.some(
        (entry) =>
            entry?.method === "recovery" &&
            Number(entry.timestamp) >= now - RECOVERY_WINDOW_SECONDS
    );
};

// ==========================================
// CHANGE PASSWORD (signed-in user)
// Confirms the current password, sets the new one and signs out
// every other session. The caller's session stays signed in.
// ==========================================

const changePassword = async ({ email, accessToken, currentPassword, newPassword }) => {
    if (!email) {
        throw new ApiError(400, "Unable to verify your account email");
    }

    const authClient = createSupabaseAuthClient();

    const { data: check, error: checkError } =
        await authClient.auth.signInWithPassword({
            email,
            password: currentPassword
        });

    if (checkError || !check?.user) {
        if (checkError?.status === 429 || checkError?.code === "over_request_rate_limit") {
            throw new ApiError(429, "Too many attempts. Please try again later.");
        }

        throw new ApiError(400, "Current password is incorrect");
    }

    // The check above created a throwaway session: end it.
    if (check.session?.access_token) {
        await supabaseAdmin.auth.admin
            .signOut(check.session.access_token, "local")
            .catch(() => {});
    }

    const { error: updateError } =
        await supabaseAdmin.auth.admin.updateUserById(check.user.id, {
            password: newPassword
        });

    if (updateError) {
        if (updateError.code === "same_password") {
            throw new ApiError(400, "New password must be different from your current password");
        }

        if (updateError.code === "weak_password") {
            throw new ApiError(400, "Please choose a stronger password");
        }

        if (process.env.NODE_ENV !== "production") {
            console.error("[AUTH CHANGE PASSWORD ERROR]:", updateError.code, updateError.message);
        }

        throw new ApiError(500, "Unable to change password");
    }

    const { error: signOutError } = await supabaseAdmin.auth.admin.signOut(
        accessToken,
        "others"
    );

    if (signOutError && process.env.NODE_ENV !== "production") {
        console.error("[AUTH CHANGE PASSWORD SIGNOUT ERROR]:", signOutError.message);
    }

    return {
        message: "Password changed successfully. Other devices have been signed out."
    };
};

const resetPassword = async (recoveryToken, newPassword) => {
    if (!recoveryToken) {
        throw new ApiError(401, "Password reset link is invalid or has expired");
    }

    // Verifies the token signature and expiry with Supabase.
    const {
        data: { user } = {},
        error
    } = await supabaseAdmin.auth.getUser(recoveryToken);

    if (error || !user) {
        throw new ApiError(401, "Password reset link is invalid or has expired");
    }

    // Only a session created from the emailed recovery link may reset
    // the password, not an ordinary login session.
    if (!isRecentRecoverySession(decodeJwtPayload(recoveryToken))) {
        throw new ApiError(
            403,
            "Please use the password reset link sent to your email"
        );
    }

    const { error: updateError } =
        await supabaseAdmin.auth.admin.updateUserById(user.id, {
            password: newPassword
        });

    if (updateError) {
        if (updateError.code === "same_password") {
            throw new ApiError(
                400,
                "New password must be different from your current password"
            );
        }

        if (updateError.code === "weak_password") {
            throw new ApiError(400, "Please choose a stronger password");
        }

        if (process.env.NODE_ENV !== "production") {
            console.error("[AUTH PASSWORD RESET ERROR]:", updateError.code, updateError.message);
        }

        throw new ApiError(500, "Unable to reset password");
    }

    // Sign out every session, including the recovery session.
    const { error: signOutError } = await supabaseAdmin.auth.admin.signOut(
        recoveryToken,
        "global"
    );

    if (signOutError && process.env.NODE_ENV !== "production") {
        console.error("[AUTH PASSWORD RESET SIGNOUT ERROR]:", signOutError.message);
    }

    return {
        message: "Password updated successfully. Please log in with your new password."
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
    refreshCustomerSession,
    requestPasswordReset,
    resetPassword,
    changePassword
};
