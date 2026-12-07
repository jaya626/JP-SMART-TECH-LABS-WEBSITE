
const authService = require("./auth.service");
const { verifyTurnstileToken } = require("../../utils/turnstile");

const getBearerToken = (req) => {
    const authHeader = req.headers.authorization;

    return authHeader?.startsWith("Bearer ")
        ? authHeader.substring(7).trim()
        : null;
};

// ==========================================
// CUSTOMER REGISTRATION
// ==========================================

const register = async (req, res, next) => {
    try {
        const result = await authService.registerCustomer({
            fullName: req.body.fullName,
            email: req.body.email,
            phone: req.body.phone,
            password: req.body.password
        });

        return res.status(201).json({
            success: true,
            message: result.message,
            data: result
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
            data: result
        });
    } catch (error) {
        next(error);
    }
};

// ==========================================
// LOGOUT CURRENT SESSION
// ==========================================

const logout = async (req, res, next) => {
    try {
        const result = await authService.logoutCustomer(getBearerToken(req));

        return res.status(200).json({
            success: true,
            message: result.message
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
        const result = await authService.refreshCustomerSession(
            req.body.refreshToken
        );

        return res.status(200).json({
            success: true,
            message: "Session refreshed successfully",
            data: result
        });
    } catch (error) {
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
            req.body.password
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
    changePassword,
    register,
    login,
    logout,
    getCurrentUser,
    refreshSession,
    forgotPassword,
    resetPassword
};
