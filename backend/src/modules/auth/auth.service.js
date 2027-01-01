
const {
    supabaseAdmin,
    createSupabaseAuthClient
} = require("../../database/supabase");

const crypto = require("crypto");
const validator = require("validator");

const ApiError = require("../../utils/ApiError");
const env = require("../../config/env");
const {
    isEmailConfigured,
    sendVerificationEmail,
    sendPasswordResetEmail,
    sendWelcomeEmail
} = require("../../services/email.service");
const { forgetDevices } = require("../../services/devicePush.service");
const { forgetToken, forgetUser } = require("../../utils/sessionCache");

// A password reset link works for this long after it was requested.
const RESET_LINK_MINUTES = 10;
const RESET_LINK_MS = RESET_LINK_MINUTES * 60 * 1000;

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
// CUSTOMER REGISTRATION (FALLBACK)
// Used only when Resend is not configured: Supabase sends its own
// verification email.
// ==========================================

const registerWithSupabaseEmail = async ({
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
// ACCOUNT LOOKUP BY EMAIL
// Returns the auth user for an email, or null when none exists.
// ==========================================

const PENDING_VERIFICATION_MESSAGE =
    "This email is already registered but not verified yet. Check your inbox for the verification link, or sign up again with the same password to get a new one. Forgot it? Use Forgot password.";

const EXISTING_ACCOUNT_MESSAGE =
    "An account with this email already exists. Please log in instead.";

// Accounts made before December 2026 were saved without Gmail's dots and
// "+tag" (john.doe@gmail.com as johndoe@gmail.com). Returns that older form,
// or null when it is the same address.
const olderEmailForm = (email) => {
    const older = validator.normalizeEmail(email);
    return older && older !== email ? older : null;
};

// The address an account is saved under: as typed, or in its older form.
const savedEmail = async (email) => {
    const older = olderEmailForm(email);
    if (!older) return email;

    const { data, error } = await supabaseAdmin
        .from("profiles")
        .select("email")
        .in("email", [email, older]);

    if (error) {
        console.error("[AUTH LOOKUP ERROR]:", error.code, error.message);
        return email;
    }

    const saved = (data || []).map((profile) => profile.email);
    return !saved.includes(email) && saved.includes(older) ? older : email;
};

const findAuthUserByEmail = async (email) => {
    const { data: profile, error } = await supabaseAdmin
        .from("profiles")
        .select("id")
        .eq("email", email)
        .maybeSingle();

    if (error) {
        console.error("[AUTH LOOKUP ERROR]:", error.code, error.message);
        throw new ApiError(500, "Unable to complete registration right now");
    }

    if (!profile) {
        return null;
    }

    const { data, error: userError } =
        await supabaseAdmin.auth.admin.getUserById(profile.id);

    if (userError || !data?.user) {
        // A profile exists, so treat the email as taken.
        return { id: profile.id, email_confirmed_at: "unknown" };
    }

    return data.user;
};

// Turns an email delivery failure into a message for the customer.
// Only an invalid address is the customer's to fix.
const verificationEmailError = (emailError) => {
    if (emailError?.details?.reason === "invalid_recipient") {
        return new ApiError(
            400,
            "We couldn't send an email to this address. Please check it and try again.",
            { code: "EMAIL_UNDELIVERABLE" }
        );
    }

    return new ApiError(
        503,
        "We can't send verification emails right now. Please try again later or contact us.",
        { code: "EMAIL_SERVICE_UNAVAILABLE" }
    );
};

const cleanUpUnfinishedSignup = async (userId) => {
    const { error } = await supabaseAdmin.auth.admin.deleteUser(userId);

    if (error) {
        console.error("[AUTH SIGNUP CLEANUP ERROR]:", userId, error.message);
    }
};

// ==========================================
// CUSTOMER REGISTRATION
// Supabase Auth stores the password as a bcrypt hash; the plain password
// is never saved or logged by this server. The verification email is sent
// through Resend, and the account cannot log in until it is verified.
// ==========================================

const registerCustomer = async ({
    fullName,
    email: typedEmail,
    phone,
    password
}) => {
    // The same mailbox may already have an account in the older form.
    const email = await savedEmail(typedEmail);

    if (!isEmailConfigured()) {
        return registerWithSupabaseEmail({ fullName, email, phone, password });
    }

    // Generating a signup link for a pending account would replace its
    // password, so a pending email only gets a new link when the password
    // matches the one it was registered with.
    const existing = await findAuthUserByEmail(email);

    if (existing) {
        if (!existing.email_confirmed_at) {
            // Same email and password again: just send a new link.
            if (await issueVerificationEmail({ email, password })) {
                return {
                    user: { id: existing.id, email },
                    session: null,
                    verificationRequired: true,
                    message: "This email is already registered and waiting for verification. We've sent a new verification link."
                };
            }

            throw new ApiError(409, PENDING_VERIFICATION_MESSAGE, {
                code: "EMAIL_NOT_VERIFIED"
            });
        }

        throw new ApiError(409, EXISTING_ACCOUNT_MESSAGE, {
            code: "EMAIL_EXISTS"
        });
    }

    const { data, error } = await supabaseAdmin.auth.admin.generateLink({
        type: "signup",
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
        if (error.code === "user_already_exists" || error.code === "email_exists") {
            throw new ApiError(409, EXISTING_ACCOUNT_MESSAGE, {
                code: "EMAIL_EXISTS"
            });
        }

        if (error.code === "weak_password") {
            throw new ApiError(400, "Please choose a stronger password.");
        }

        if (error.code === "over_request_rate_limit" || error.status === 429) {
            throw new ApiError(
                429,
                "Too many registration attempts. Please try again later."
            );
        }

        console.error("[AUTH REGISTER ERROR]:", error.code, error.message);
        throw new ApiError(400, "Customer registration failed");
    }

    const user = data?.user;
    const tokenHash = data?.properties?.hashed_token;

    if (!user || !tokenHash) {
        console.error("[AUTH REGISTER ERROR]: Supabase returned no user or token");
        throw new ApiError(500, "Unable to complete registration right now");
    }

    // The database trigger creates the profile; fill in the rest.
    const { error: profileError } = await supabaseAdmin
        .from("profiles")
        .update({
            full_name: fullName,
            email,
            phone
        })
        .eq("id", user.id);

    if (profileError) {
        console.error("[AUTH PROFILE UPDATE ERROR]:", profileError.code, profileError.message);
        await cleanUpUnfinishedSignup(user.id);
        throw new ApiError(500, "Unable to complete customer profile setup");
    }

    try {
        await sendVerificationEmail({
            to: email,
            fullName,
            tokenHash,
            type: "signup"
        });
    } catch (emailError) {
        // Without the email the account could never be verified, so remove
        // it and let the customer try again.
        await cleanUpUnfinishedSignup(user.id);
        throw verificationEmailError(emailError);
    }

    return {
        user: {
            id: user.id,
            email: user.email
        },
        session: null,
        verificationRequired: true,
        message: "Account created. We've sent a verification link to your email."
    };
};

// ==========================================
// VERIFY EMAIL
// Exchanges the one-time token from the emailed link for a session,
// then sends the welcome email.
// ==========================================

const verifyEmail = async ({ tokenHash }) => {
    const authClient = createSupabaseAuthClient();

    const { data, error } = await authClient.auth.verifyOtp({
        token_hash: tokenHash,
        type: "email"
    });

    if (error || !data?.user || !data?.session) {
        if (error?.code === "over_request_rate_limit" || error?.status === 429) {
            throw new ApiError(429, "Too many attempts. Please try again later.");
        }

        throw new ApiError(
            400,
            "This verification link is invalid or has expired. Please request a new one."
        );
    }

    let profile;

    try {
        profile = await getProfileById(data.user.id);
    } catch (profileError) {
        await supabaseAdmin.auth.admin
            .signOut(data.session.access_token, "local")
            .catch(() => {});

        throw profileError;
    }

    if (isEmailConfigured()) {
        // The email is a courtesy: a delivery problem must not undo the
        // verification, so it is not awaited.
        sendWelcomeEmail({
            to: profile.email || data.user.email,
            fullName: profile.full_name,
            userId: data.user.id
        }).catch(() => {});
    }

    return {
        user: {
            id: data.user.id,
            email: data.user.email
        },
        profile,
        session: data.session,
        message: "Your email is verified. Welcome to JP SMART TECH LABS!"
    };
};

// ==========================================
// RESEND VERIFICATION EMAIL
// Needs the password chosen at sign-up. Supabase reports
// "email_not_confirmed" only after the password matched, which proves the
// caller owns the pending account. A fresh signup link is then generated
// with that same password, so nothing about the account changes.
// (A magic link is not used: Supabase clears the password of an
// unverified account confirmed that way.)
// ==========================================

const RESEND_VERIFICATION_MESSAGE =
    "If these details match an account waiting for verification, a new link has been sent to the email.";

const issueVerificationEmail = async ({ email, password }) => {
    const { error: checkError } =
        await createSupabaseAuthClient().auth.signInWithPassword({ email, password });

    if (checkError?.code === "over_request_rate_limit" || checkError?.status === 429) {
        throw new ApiError(429, "Too many attempts. Please try again later.");
    }

    // Wrong password, unknown email, or already verified: send nothing.
    if (checkError?.code !== "email_not_confirmed") {
        return false;
    }

    const { data, error } = await supabaseAdmin.auth.admin.generateLink({
        type: "signup",
        email,
        password
    });

    const tokenHash = data?.properties?.hashed_token;

    if (error || !tokenHash) {
        console.error("[AUTH RESEND VERIFICATION ERROR]:", error?.code, error?.message);
        throw new ApiError(500, "Unable to send a new verification email right now");
    }

    try {
        await sendVerificationEmail({
            to: email,
            fullName: data.user?.user_metadata?.full_name,
            tokenHash,
            type: "signup"
        });
    } catch (emailError) {
        throw verificationEmailError(emailError);
    }

    return true;
};

const resendVerification = async ({ email: typedEmail, password }) => {
    const email = await savedEmail(typedEmail);

    if (!isEmailConfigured()) {
        const { error } = await createSupabaseAuthClient().auth.resend({
            type: "signup",
            email
        });

        if (error?.code === "over_email_send_rate_limit" || error?.status === 429) {
            throw new ApiError(429, "Please wait a few minutes before requesting another email.");
        }

        return { message: RESEND_VERIFICATION_MESSAGE };
    }

    await issueVerificationEmail({ email, password });

    return { message: RESEND_VERIFICATION_MESSAGE };
};

// ==========================================
// CUSTOMER / SELLER LOGIN
// ==========================================

// Admins work in the seller panel.
const canUsePortal = (role, portal) =>
    role === portal || (role === "admin" && portal === "seller");

const loginCustomer = async ({
    email,
    password,
    expectedRole = "customer"
}) => {
    if (!["customer", "seller"].includes(expectedRole)) {
        throw new ApiError(400, "Invalid account type");
    }

    const authClient = createSupabaseAuthClient();

    let { data, error } =
        await authClient.auth.signInWithPassword({
            email,
            password
        });

    // Both forms can have an account (one made with Google): try the older
    // one when the password does not fit the address as typed.
    const older = olderEmailForm(email);
    if (error?.code === "invalid_credentials" && older) {
        ({ data, error } = await authClient.auth.signInWithPassword({ email: older, password }));
    }

    // Supabase only reports an unconfirmed email after the password matched.
    if (error?.code === "email_not_confirmed") {
        throw new ApiError(
            403,
            "Please verify your email address before logging in. Check your inbox for the confirmation link.",
            { code: "EMAIL_NOT_VERIFIED" }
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

    if (!canUsePortal(profile.role, expectedRole)) {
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

    forgetToken(accessToken);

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

    // Supabase being unreachable or busy says nothing about the session:
    // keep it, so the visitor stays signed in and the next try can work.
    if (error && (error.name === "AuthRetryableFetchError" || error.status === 429 || error.status >= 500)) {
        throw new ApiError(503, "Unable to renew your session right now. Please try again.");
    }

    if (error || !data.user || !data.session) {
        throw new ApiError(401, "Invalid or expired refresh token");
    }

    let profile;

    try {
        profile = await getProfileById(data.user.id);
    } catch (profileError) {
        // Only a closed account ends the session, not a database hiccup.
        if (profileError.statusCode === 403) {
            await supabaseAdmin.auth.admin.signOut(
                data.session.access_token,
                "local"
            );
        }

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

// One reset email per address per minute, whichever IP asks, so nobody
// can flood someone's inbox.
const RESET_EMAIL_COOLDOWN_MS = 60 * 1000;
const lastResetEmailAt = new Map();

const RESET_REQUEST_MESSAGE =
    "If an account exists for this email, a password reset link has been sent.";

const requestPasswordResetWithSupabase = async (email) => {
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
};

// The link in the email goes straight to /reset-password?token=..., so it
// does not depend on Supabase's mailer or its redirect URL list.
const requestPasswordReset = async (typedEmail) => {
    const email = await savedEmail(typedEmail);

    if (!isEmailConfigured()) {
        await requestPasswordResetWithSupabase(email);
        return { message: RESET_REQUEST_MESSAGE };
    }

    const now = Date.now();
    if (now - (lastResetEmailAt.get(email) || 0) < RESET_EMAIL_COOLDOWN_MS) {
        return { message: RESET_REQUEST_MESSAGE };
    }
    // Forget addresses whose wait is over, so the list cannot keep growing.
    for (const [address, sentAt] of lastResetEmailAt) {
        if (now - sentAt < RESET_EMAIL_COOLDOWN_MS) break; // oldest first
        lastResetEmailAt.delete(address);
    }
    lastResetEmailAt.delete(email);
    lastResetEmailAt.set(email, now);

    // Recovery links are never created for unknown emails (no account is made).
    const { data, error } = await supabaseAdmin.auth.admin.generateLink({
        type: "recovery",
        email
    });

    const tokenHash = data?.properties?.hashed_token;

    if (error || !tokenHash) {
        if (error && !["user_not_found", "email_not_found"].includes(error.code) && error.status !== 404) {
            console.error("[AUTH PASSWORD RESET LINK ERROR]:", error.code, error.message);
        }

        // Same answer whether or not the email exists (prevents account enumeration).
        return { message: RESET_REQUEST_MESSAGE };
    }

    try {
        await sendPasswordResetEmail({
            to: email,
            fullName: data.user?.user_metadata?.full_name,
            tokenHash,
            validMinutes: RESET_LINK_MINUTES
        });
    } catch (emailError) {
        // Logged in the email service; the answer stays the same.
    }

    return { message: RESET_REQUEST_MESSAGE };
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

// Supabase keeps the time the reset email was requested on the user.
const isResetStillValid = (user) => {
    const sentAt = Date.parse(user?.recovery_sent_at || "");
    return Number.isFinite(sentAt) && Date.now() - sentAt <= RESET_LINK_MS;
};

// True for a session opened from an emailed link after the reset was
// requested. Supabase records these as "otp" ("recovery" in some versions);
// an ordinary login is "password" or "oauth" and may not reset a password.
const isFromResetLink = (claims, user) => {
    // Session times are whole seconds.
    const sentAt = Math.floor(Date.parse(user.recovery_sent_at) / 1000);

    return Array.isArray(claims?.amr) && claims.amr.some(
        (entry) =>
            ["otp", "recovery"].includes(entry?.method) &&
            Number(entry.timestamp) >= sentAt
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

    forgetUser(check.user.id);

    await forgetDevices(check.user.id);

    return {
        message: "Password changed successfully. Other devices have been signed out."
    };
};

const expiredResetLink = () => new ApiError(
    401,
    "This password reset link is invalid or has expired. Please request a new one."
);

// Supabase accepts each emailed token once. The session it gives is kept
// until the link expires, so a refused password (such as the current one)
// can be corrected without asking for another email.
const openResetLinks = new Map();

// Exchanges the token from our emailed link for a recovery session.
const recoverySessionFromTokenHash = async (tokenHash) => {
    for (const [key, link] of openResetLinks) {
        if (Date.now() > link.until) openResetLinks.delete(key);
    }

    const open = openResetLinks.get(tokenHash);
    if (open) return open.accessToken;

    const { data, error } = await createSupabaseAuthClient().auth.verifyOtp({
        token_hash: tokenHash,
        type: "recovery"
    });

    if (error || !data?.session?.access_token) {
        if (error?.status === 429 || error?.code === "over_request_rate_limit") {
            throw new ApiError(429, "Too many attempts. Please try again later.");
        }

        throw expiredResetLink();
    }

    const accessToken = data.session.access_token;
    openResetLinks.set(tokenHash, { accessToken, until: Date.now() + RESET_LINK_MS });
    return accessToken;
};

// Supabase's admin update does not compare the new password with the old
// one, so try to sign in with it: success means it is the current password.
const assertNotCurrentPassword = async (email, newPassword) => {
    const { data, error } = await createSupabaseAuthClient().auth.signInWithPassword({
        email,
        password: newPassword
    });

    if (error?.code === "invalid_credentials") return;

    if (!error && data?.session) {
        // End the throwaway session.
        await supabaseAdmin.auth.admin
            .signOut(data.session.access_token, "local")
            .catch(() => {});
        throw new ApiError(400, "New password must be different from your current password");
    }

    if (error?.status === 429 || error?.code === "over_request_rate_limit") {
        throw new ApiError(429, "Too many attempts. Please try again later.");
    }

    console.error("[AUTH PASSWORD RESET CHECK ERROR]:", error?.code, error?.message);
    throw new ApiError(500, "Unable to reset password. Please try again.");
};

// tokenHash: the token from the link we email through Resend, or
// recoveryToken: a recovery access token (Supabase's own link).
const resetPassword = async (recoveryToken, newPassword, tokenHash) => {
    if (tokenHash) {
        recoveryToken = await recoverySessionFromTokenHash(tokenHash);
    }

    if (!recoveryToken) {
        throw expiredResetLink();
    }

    // Verifies the token signature and expiry with Supabase.
    const {
        data: { user } = {},
        error
    } = await supabaseAdmin.auth.getUser(recoveryToken);

    if (error || !user || !isResetStillValid(user)) {
        throw expiredResetLink();
    }

    // Only a session created from the emailed link may reset the password,
    // not an ordinary login session.
    if (!isFromResetLink(decodeJwtPayload(recoveryToken), user)) {
        throw new ApiError(
            403,
            "Please use the password reset link sent to your email"
        );
    }

    await assertNotCurrentPassword(user.email, newPassword);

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

    openResetLinks.delete(tokenHash);

    // Sign out every session, including the recovery session.
    const { error: signOutError } = await supabaseAdmin.auth.admin.signOut(
        recoveryToken,
        "global"
    );

    if (signOutError && process.env.NODE_ENV !== "production") {
        console.error("[AUTH PASSWORD RESET SIGNOUT ERROR]:", signOutError.message);
    }

    forgetUser(user.id);

    await forgetDevices(user.id);

    return {
        message: "Password updated successfully. Please log in with your new password."
    };
};

// ==========================================
// GOOGLE SIGN-IN (OAuth with PKCE)
// 1. startGoogleSignIn returns the Google consent URL and a one-time
//    code verifier, which the browser keeps until Google sends it back.
// 2. completeGoogleSignIn exchanges the returned code plus that verifier
//    for a Supabase session. A code is useless without the verifier.
//
// With GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET set, Google returns to our
// own site, so its page names our site and not the Supabase address. Without
// them, Supabase sits in between.
// ==========================================

const OAUTH_SETTINGS_CACHE_MS = 60 * 1000;
let oauthSettingsCache = { at: 0, google: false };

const isGoogleEnabled = async () => {
    if (Date.now() - oauthSettingsCache.at < OAUTH_SETTINGS_CACHE_MS) {
        return oauthSettingsCache.google;
    }

    try {
        const response = await fetch(`${env.SUPABASE_URL}/auth/v1/settings`, {
            headers: { apikey: env.SUPABASE_ANON_KEY },
            signal: AbortSignal.timeout(8000)
        });
        const settings = await response.json();

        oauthSettingsCache = {
            at: Date.now(),
            google: Boolean(settings?.external?.google)
        };
    } catch (error) {
        console.error("[AUTH GOOGLE SETTINGS ERROR]:", error.message);
        return false;
    }

    return oauthSettingsCache.google;
};

const base64Url = (buffer) => buffer.toString("base64url");

// Google sends the visitor back to the site they started on (for example
// jpsmarttechlabs.com or www.jpsmarttechlabs.com), because the one-time
// verifier is kept in that site's tab. Only sites listed in FRONTEND_URL
// are used; anything else falls back to the main site.
const googleReturnSite = (origin) => {
    const clean = typeof origin === "string" ? origin.trim().replace(/\/+$/, "") : "";
    return env.FRONTEND_ORIGINS.includes(clean) ? clean : env.FRONTEND_URL.replace(/\/$/, "");
};

const usesOwnGoogleClient = () => Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);

const googleReturnUrl = (origin) => `${googleReturnSite(origin)}/auth/callback`;

const startGoogleSignIn = async ({ origin } = {}) => {
    if (!(await isGoogleEnabled())) {
        throw new ApiError(
            503,
            "Google sign-in isn't available yet. Please use your email and password."
        );
    }

    const codeVerifier = base64Url(crypto.randomBytes(48));
    const codeChallenge = base64Url(
        crypto.createHash("sha256").update(codeVerifier).digest()
    );

    if (usesOwnGoogleClient()) {
        const googleUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
        googleUrl.search = new URLSearchParams({
            client_id: env.GOOGLE_CLIENT_ID,
            redirect_uri: googleReturnUrl(origin),
            response_type: "code",
            scope: "openid email profile",
            code_challenge: codeChallenge,
            code_challenge_method: "S256",
            prompt: "select_account"
        }).toString();

        return { url: googleUrl.toString(), codeVerifier };
    }

    const url = new URL(`${env.SUPABASE_URL}/auth/v1/authorize`);
    url.search = new URLSearchParams({
        provider: "google",
        redirect_to: googleReturnUrl(origin),
        code_challenge: codeChallenge,
        code_challenge_method: "s256",
        // Always show Google's account chooser.
        prompt: "select_account"
    }).toString();

    return { url: url.toString(), codeVerifier };
};

// Swaps Google's code for its signed ID token. Null when the code is used,
// expired or does not match the verifier.
const exchangeGoogleCode = async ({ code, codeVerifier, origin }) => {
    const response = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        body: new URLSearchParams({
            grant_type: "authorization_code",
            client_id: env.GOOGLE_CLIENT_ID,
            client_secret: env.GOOGLE_CLIENT_SECRET,
            redirect_uri: googleReturnUrl(origin),
            code,
            code_verifier: codeVerifier
        }),
        signal: AbortSignal.timeout(10000)
    });
    const tokens = await response.json().catch(() => null);

    if (response.ok && tokens?.id_token) return tokens;

    console.warn("[AUTH GOOGLE CODE]:", response.status, tokens?.error || "");

    // Anything but a bad code is a setup or Google problem, not the visitor's.
    if (tokens?.error !== "invalid_grant") {
        throw new ApiError(502, "Google sign-in is unavailable right now. Please try again.");
    }
    return null;
};

// A Google account created moments ago gets the welcome email.
const NEW_ACCOUNT_WINDOW_MS = 10 * 60 * 1000;

const completeGoogleSignIn = async ({ code, codeVerifier, origin, accountType = "customer" }) => {
    let session;

    try {
        let grant = "pkce";
        let credentials = { auth_code: code, code_verifier: codeVerifier };

        if (usesOwnGoogleClient()) {
            const tokens = await exchangeGoogleCode({ code, codeVerifier, origin });

            if (!tokens) {
                throw new ApiError(
                    400,
                    "Google sign-in expired or was cancelled. Please try again."
                );
            }

            // Supabase checks Google's signature and finds the same account.
            grant = "id_token";
            credentials = {
                provider: "google",
                id_token: tokens.id_token,
                access_token: tokens.access_token
            };
        }

        const response = await fetch(
            `${env.SUPABASE_URL}/auth/v1/token?grant_type=${grant}`,
            {
                method: "POST",
                headers: {
                    apikey: env.SUPABASE_ANON_KEY,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(credentials),
                signal: AbortSignal.timeout(10000)
            }
        );

        session = await response.json().catch(() => null);

        if (!response.ok) {
            if (response.status === 429) {
                throw new ApiError(429, "Too many attempts. Please try again later.");
            }

            console.warn("[AUTH GOOGLE EXCHANGE]:", response.status, session?.error_code || session?.code || "");
            session = null;
        }
    } catch (error) {
        if (error instanceof ApiError) throw error;
        console.error("[AUTH GOOGLE EXCHANGE ERROR]:", error.message);
        throw new ApiError(502, "Google sign-in is unavailable right now. Please try again.");
    }

    const user = session?.user;

    if (!user || !session?.access_token || !session?.refresh_token) {
        throw new ApiError(
            400,
            "Google sign-in expired or was cancelled. Please try again."
        );
    }

    let profile;

    try {
        profile = await getProfileById(user.id);
    } catch (profileError) {
        await supabaseAdmin.auth.admin
            .signOut(session.access_token, "local")
            .catch(() => {});
        throw profileError;
    }

    if (!canUsePortal(profile.role, accountType)) {
        await supabaseAdmin.auth.admin
            .signOut(session.access_token, "local")
            .catch(() => {});

        throw new ApiError(
            403,
            "This account cannot access the selected login portal"
        );
    }

    const isNewAccount =
        Date.now() - new Date(user.created_at).getTime() < NEW_ACCOUNT_WINDOW_MS;

    if (isNewAccount && isEmailConfigured()) {
        sendWelcomeEmail({
            to: profile.email || user.email,
            fullName: profile.full_name,
            userId: user.id
        }).catch(() => {});
    }

    // Same shape as the password login response.
    const { user: _sessionUser, ...sessionWithoutUser } = session;

    return {
        user: {
            id: user.id,
            email: user.email
        },
        profile,
        session: sessionWithoutUser,
        isNewAccount
    };
};

// ==========================================
// EXPORT SERVICE
// ==========================================

module.exports = {
    startGoogleSignIn,
    completeGoogleSignIn,
    registerCustomer,
    verifyEmail,
    resendVerification,
    loginCustomer,
    logoutCustomer,
    getCurrentCustomer,
    refreshCustomerSession,
    requestPasswordReset,
    resetPassword,
    changePassword
};
