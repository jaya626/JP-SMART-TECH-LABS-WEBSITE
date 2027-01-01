
const authService = require("./auth.service");
const { verifyTurnstileToken } = require("../../utils/turnstile");
const {
    bearerToken: getBearerToken,
    getRequestToken,
    getRefreshCookie,
    clearSessionCookies,
    withSessionCookies
} = require("../../utils/session");

// "Keep me signed in" from the sign-in form.
const wantsRemember = (req) => req.body?.remember === true;

// ==========================================
// CUSTOMER REGISTRATION
// ==========================================

const register = async (req, res, next) => {
    try {
        await verifyTurnstileToken(req.body.captchaToken, req.ip);

        const result = await authService.registerCustomer({
            fullName: req.body.fullName,
            email: req.body.email,
            phone: req.body.phone,
            password: req.body.password
        });

        return res.status(201).json({
            success: true,
            message: result.message,
            data: withSessionCookies(res, result, { remember: true })
        });
    } catch (error) {
        next(error);
    }
};

// ==========================================
// VERIFY EMAIL (TOKEN FROM THE EMAILED LINK)
// ==========================================

const verifyEmail = async (req, res, next) => {
    try {
        const result = await authService.verifyEmail({
            tokenHash: req.body.token
        });

        return res.status(200).json({
            success: true,
            message: result.message,
            data: withSessionCookies(res, result, { remember: true })
        });
    } catch (error) {
        next(error);
    }
};

// ==========================================
// RESEND VERIFICATION EMAIL
// ==========================================

const resendVerification = async (req, res, next) => {
    try {
        const result = await authService.resendVerification({
            email: req.body.email,
            password: req.body.password
        });

        return res.status(200).json({
            success: true,
            message: result.message
        });
    } catch (error) {
        next(error);
    }
};

// ==========================================
// GOOGLE SIGN-IN
// ==========================================

const googleStart = async (req, res, next) => {
    try {
        // The browser's Origin header says which of our sites to return to.
        const result = await authService.startGoogleSignIn({
            origin: req.get("origin")
        });

        return res.status(200).json({
            success: true,
            message: "Continue to Google",
            data: result
        });
    } catch (error) {
        next(error);
    }
};

const googleCallback = async (req, res, next) => {
    try {
        const result = await authService.completeGoogleSignIn({
            code: req.body.code,
            codeVerifier: req.body.codeVerifier,
            origin: req.get("origin"),
            accountType: req.body.accountType || "customer"
        });

        return res.status(200).json({
            success: true,
            message: "Login successful",
            data: withSessionCookies(res, result, { remember: wantsRemember(req) })
        });
    } catch (error) {
        next(error);
    }
};

// ==========================================
// CUSTOMER / SELLER LOGIN
// ==========================================

const login = async (req, res, next) => {
    try {
        await verifyTurnstileToken(req.body.captchaToken, req.ip);

        const result = await authService.loginCustomer({
            email: req.body.email,
            password: req.body.password,
            expectedRole: req.body.accountType
        });

        return res.status(200).json({
            success: true,
            message: "Login successful",
            data: withSessionCookies(res, result, { remember: wantsRemember(req) })
        });
    } catch (error) {
        next(error);
    }
};

// ==========================================
// LOGOUT CURRENT SESSION
// ==========================================

// Always succeeds and always clears the cookies, so a visitor can never be
// stuck signed in. The session is also ended at Supabase (its refresh token
// stops working), even when the short-lived access token has expired.
const logout = async (req, res, next) => {
    try {
        let accessToken = getRequestToken(req);
        const refreshToken = getRefreshCookie(req);

        let ended = accessToken
            ? await authService.logoutCustomer(accessToken).then(() => true, () => false)
            : false;

        if (!ended && refreshToken) {
            const refreshed = await authService.refreshCustomerSession(refreshToken).catch(() => null);
            accessToken = refreshed?.session?.access_token;
            if (accessToken) {
                ended = await authService.logoutCustomer(accessToken).then(() => true, () => false);
            }
        }

        clearSessionCookies(res);

        return res.status(200).json({
            success: true,
            message: "Logout successful"
        });
    } catch (error) {
        next(error);
    }
};

// ==========================================
// GET CURRENT USER PROFILE
// ==========================================

const getCurrentUser = async (req, res, next) => {
    try {
        const profile = await authService.getCurrentCustomer(req.user.id);

        return res.status(200).json({
            success: true,
            message: "Profile retrieved successfully",
            data: { profile }
        });
    } catch (error) {
        next(error);
    }
};

// ==========================================
// REFRESH ACCESS TOKEN
// ==========================================

const refreshSession = async (req, res, next) => {
    try {
        // The refresh cookie; a refresh token in the body is accepted once
        // from pages that signed in before sessions moved into cookies, so
        // nobody is signed out by the change.
        const refreshToken = getRefreshCookie(req) || req.body?.refreshToken;

        const result = await authService.refreshCustomerSession(refreshToken);

        // Supabase refresh tokens are single use: the cookie now holds the
        // new one, and the old one can no longer be replayed.
        return res.status(200).json({
            success: true,
            message: "Session refreshed successfully",
            data: withSessionCookies(res, result, { remember: wantsRemember(req) })
        });
    } catch (error) {
        // A refused refresh token ends the session in this browser too.
        if (error?.statusCode === 401 || error?.statusCode === 403 || error?.statusCode === 400) {
            clearSessionCookies(res);
        }
        next(error);
    }
};

// ==========================================
// FORGOT PASSWORD (SEND RESET EMAIL)
// ==========================================

const forgotPassword = async (req, res, next) => {
    try {
        const result = await authService.requestPasswordReset(req.body.email);

        return res.status(200).json({
            success: true,
            message: result.message
        });
    } catch (error) {
        next(error);
    }
};

// ==========================================
// RESET PASSWORD (RECOVERY TOKEN IN BEARER HEADER)
// ==========================================

const resetPassword = async (req, res, next) => {
    try {
        const result = await authService.resetPassword(
            getBearerToken(req),
            req.body.password,
            req.body.token
        );

        return res.status(200).json({
            success: true,
            message: result.message
        });
    } catch (error) {
        next(error);
    }
};

// POST /api/v1/auth/change-password
const changePassword = async (req, res, next) => {
    try {
        const result = await authService.changePassword({
            email: req.user.email,
            accessToken: req.accessToken,
            currentPassword: req.body.currentPassword,
            newPassword: req.body.newPassword
        });

        return res.status(200).json({
            success: true,
            message: result.message
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    googleStart,
    googleCallback,
    changePassword,
    register,
    verifyEmail,
    resendVerification,
    login,
    logout,
    getCurrentUser,
    refreshSession,
    forgotPassword,
    resetPassword
};
