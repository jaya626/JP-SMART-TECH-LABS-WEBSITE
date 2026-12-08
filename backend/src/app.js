
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");
const rateLimit = require("express-rate-limit");

// ==========================================
// CONFIGURATION
// ==========================================

const env = require("./config/env");

// ==========================================
// ROUTE IMPORTS
// ==========================================

// Authentication
const authRoutes = require("./modules/auth/auth.routes");

// Contact form
const contactRoutes = require("./modules/contact/contact.routes");

// Customer Categories
const categoryRoutes = require("./modules/categories/category.routes");

// Products
const productRoutes = require("./modules/products/product.routes");
const productImageRoutes = require("./modules/products/product-image.routes");
const productMaterialRoutes = require("./modules/products/product-material.routes");
const cartRoutes = require("./modules/cart/cart.routes");
const wishlistRoutes = require("./modules/wishlist/wishlist.routes");
const accountRoutes = require("./modules/account/account.routes");
const sellerRoutes = require("./modules/seller/seller.routes");
const checkoutRoutes = require("./modules/checkout/checkout.routes");

// ==========================================
// ERROR MIDDLEWARE
// ==========================================

const notFound = require("./middleware/notFound");
const errorHandler = require("./middleware/errorHandler");

// ==========================================
// EXPRESS APPLICATION
// ==========================================

const app = express();

// ==========================================
// SECURITY MIDDLEWARE
// ==========================================

app.use(helmet());

app.use(
    cors({
        origin: env.FRONTEND_URL,
        credentials: true,
        methods: [
            "GET",
            "POST",
            "PUT",
            "PATCH",
            "DELETE",
            "OPTIONS"
        ],
        allowedHeaders: [
            "Content-Type",
            "Authorization"
        ]
    })
);

// ==========================================
// REQUEST LOGGING
// ==========================================

if (env.NODE_ENV === "development") {
    app.use(morgan("dev"));
}

// ==========================================
// BODY PARSING
// ==========================================

app.use(express.json({ limit: "1mb" }));

app.use(
    express.urlencoded({
        extended: true,
        limit: "1mb"
    })
);

// ==========================================
// ROOT ROUTE
// ==========================================

app.get("/", (req, res) => {
    res.status(200).json({
        success: true,
        message: "Welcome to JP SMART TECH LABS API",
        version: env.API_VERSION,
        environment: env.NODE_ENV
    });
});

// ==========================================
// HEALTH CHECK
// ==========================================

app.get(`/api/${env.API_VERSION}/health`, (req, res) => {
    res.status(200).json({
        success: true,
        message: "JP SMART TECH LABS Backend is running",
        timestamp: new Date().toISOString()
    });
});

// ==========================================
// API RATE LIMITER
// ==========================================

const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100,
    standardHeaders: true,
    legacyHeaders: false,

    skip: (req) => req.path === "/health",

    message: {
        success: false,
        message: "Too many requests. Please try again later."
    }
});

app.use(`/api/${env.API_VERSION}`, apiLimiter);

// ==========================================
// AUTHENTICATION ROUTES
// ==========================================

app.use(
    `/api/${env.API_VERSION}/auth`,
    authRoutes
);

// ==========================================
// PUBLIC CONTACT FORM
// ==========================================

app.use(
    `/api/${env.API_VERSION}/contact`,
    contactRoutes
);

// ==========================================
// CUSTOMER CART ROUTES
// ==========================================

app.use(
    `/api/${env.API_VERSION}/cart`,
    cartRoutes
);

// ==========================================
// CUSTOMER WISHLIST ROUTES
// ==========================================

app.use(
    `/api/${env.API_VERSION}/wishlist`,
    wishlistRoutes
);

// ==========================================
// CUSTOMER ACCOUNT ROUTES
// Profile, addresses and order history
// ==========================================

app.use(
    `/api/${env.API_VERSION}/account`,
    accountRoutes
);

// ==========================================
// CUSTOMER CHECKOUT ROUTES
// Quote, place order, online payment
// ==========================================

app.use(
    `/api/${env.API_VERSION}/checkout`,
    checkoutRoutes
);

// ==========================================
// SELLER PANEL ROUTES
// Seller/admin only: catalogue, orders, payments, settings
// ==========================================

app.use(
    `/api/${env.API_VERSION}/seller`,
    sellerRoutes
);

// ==========================================
// CUSTOMER CATEGORY ROUTES
// PUBLIC READ-ONLY ACCESS
// ==========================================

app.use(
    `/api/${env.API_VERSION}/categories`,
    categoryRoutes
);

// ==========================================
// PRODUCT MATERIAL ROUTES
// ==========================================

app.use(
    `/api/${env.API_VERSION}/products`,
    productMaterialRoutes
);

// ==========================================
// PRODUCT CRUD ROUTES
// IMPORTANT: Mount before image routes
// ==========================================

app.use(
    `/api/${env.API_VERSION}/products`,
    productRoutes
);

// ==========================================
// PRODUCT IMAGE ROUTES
// Protected by authentication middleware
// ==========================================

app.use(
    `/api/${env.API_VERSION}/products`,
    productImageRoutes
);

// ==========================================
// 404 NOT FOUND HANDLER
// ==========================================

app.use(notFound);

// ==========================================
// GLOBAL ERROR HANDLER
// ==========================================

app.use(errorHandler);

// ==========================================
// EXPORT APPLICATION
// ==========================================

module.exports = app;





