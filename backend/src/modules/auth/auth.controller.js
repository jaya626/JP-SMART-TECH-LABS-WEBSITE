
const authService = require("./auth.service");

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
        const authHeader = req.headers.authorization;
        const accessToken = authHeader?.startsWith("Bearer ")
            ? authHeader.substring(7).trim()
            : null;

        const result = await authService.logoutCustomer(accessToken);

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

module.exports = {
    register,
    login,
    logout,
    getCurrentUser,
    refreshSession
};
