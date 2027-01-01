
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
const productReviewRoutes = require("./modules/products/product-review.routes");
const serviceRequestRoutes = require("./modules/services/serviceRequest.routes");
const promotionRoutes = require("./modules/promotions/promotion.routes");
const customPrintRoutes = require("./modules/customPrint/customPrint.routes");
const { router: razorpayWebhook } = require("./modules/checkout/razorpay.webhook");
const unsubscribeRoutes = require("./modules/notifications/unsubscribe.routes");
const { publicCache, clearCacheOnWrite, cacheStats } = require("./middleware/publicCache");
const { csrfProtection } = require("./middleware/csrf");

// ==========================================
// ERROR MIDDLEWARE
// ==========================================

const clientIp = require("./middleware/clientIp");
const notFound = require("./middleware/notFound");
const errorHandler = require("./middleware/errorHandler");

// ==========================================
// EXPRESS APPLICATION
// ==========================================

const app = express();

// ==========================================
// SECURITY MIDDLEWARE
// ==========================================

// Behind a hosting proxy (Render, Railway, Nginx...) the visitor's IP is in
// X-Forwarded-For. Without this every visitor would share one rate limit.
// TRUST_PROXY sets the number of proxy hops (default 1 in production).
const trustProxy = env.TRUST_PROXY ?? (env.NODE_ENV === "production" ? 1 : 0);
if (trustProxy) {
    app.set("trust proxy", trustProxy);
}

// Before anything that reads req.ip (rate limits, CAPTCHA).
app.use(clientIp);

// The API only returns JSON, so its responses may load nothing and may not
// be framed: the strictest content security policy there is.
app.use(
    helmet({
        contentSecurityPolicy: {
            useDefaults: false,
            directives: {
                defaultSrc: ["'none'"],
                baseUri: ["'none'"],
                formAction: ["'none'"],
                frameAncestors: ["'none'"]
            }
        },
        frameguard: { action: "deny" }
    })
);

// FRONTEND_URL may list several sites, comma separated
// (e.g. "https://example.com,https://www.example.com").
// In development any local port is allowed too (Vite moves to 5174, 5175...
// when 5173 is busy, and `vite preview` uses 4173). Never in production.
const allowedOrigins = new Set(env.FRONTEND_ORIGINS);
const LOCAL_DEV_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1):\d{2,5}$/;

const isAllowedOrigin = (origin) =>
    allowedOrigins.has(origin) ||
    (env.NODE_ENV !== "production" && LOCAL_DEV_ORIGIN.test(origin));

app.use(
    cors({
        // Requests without an Origin header (curl, server-to-server) carry
        // no CORS headers; browsers from other sites are refused.
        origin: (origin, callback) => callback(null, !origin || isAllowedOrigin(origin)),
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
            "Authorization",
            "X-CSRF-Token"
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

// Razorpay's webhook is signed over the raw body, so it is mounted before
// the JSON parser (and outside the rate limit: Razorpay retries in bursts).
app.use(`/api/${env.API_VERSION}/payments/razorpay/webhook`, razorpayWebhook);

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
        version: env.API_VERSION
    });
});

// ==========================================
// HEALTH CHECK
// ==========================================

// API answers are private by default: browsers and CDNs must not keep
// them. The public catalogue routes below replace this with a short public
// cache (middleware/publicCache.js).
app.use(`/api/${env.API_VERSION}`, (req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
});

app.get(`/api/${env.API_VERSION}/health`, (req, res) => {
    res.status(200).json({
        success: true,
        message: "JP SMART TECH LABS Backend is running",
        timestamp: new Date().toISOString(),
        // Catalogue cache counters since the last restart (no visitor data).
        cache: cacheStats()
    });
});

// ==========================================
// API RATE LIMITER
// ==========================================

// Catalogue answers already in memory cost almost nothing, and many phones on
// one mobile network share an address. Those answers count towards this much
// higher limit only, so shoppers do not use up each other's allowance.
const isCachedAnswer = (res) => String(res.getHeader("X-Cache") || "").startsWith("HIT");

const floodLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: env.API_RATE_LIMIT_MAX * 20,
    standardHeaders: false,
    legacyHeaders: false,
    skip: (req) => req.path === "/health",
    message: {
        success: false,
        message: "Too many requests. Please try again later."
    }
});

app.use(`/api/${env.API_VERSION}`, floodLimiter);

// General limit per visitor (IP). One page view makes 5-7 API calls, so
// 100 was reached after about 15 pages. Login, sign-up and email routes
// keep their own much stricter limits (auth.routes.js).
const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: env.API_RATE_LIMIT_MAX,
    standardHeaders: true,
    legacyHeaders: false,

    skip: (req) => req.path === "/health",
    skipSuccessfulRequests: true,
    requestWasSuccessful: (req, res) => isCachedAnswer(res),

    message: {
        success: false,
        message: "Too many requests. Please try again later."
    }
});

app.use(`/api/${env.API_VERSION}`, apiLimiter);
// Signed links in offer emails (no session involved).
app.use(`/api/${env.API_VERSION}/notifications/unsubscribe`, unsubscribeRoutes);
// Cookie sessions: state-changing requests must come from our own pages.
app.use(`/api/${env.API_VERSION}`, csrfProtection({ isAllowedOrigin }));
app.use(`/api/${env.API_VERSION}`, clearCacheOnWrite);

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
    publicCache({ ttlMs: 5 * 60 * 1000 }),
    categoryRoutes
);

// ==========================================
// HOME PAGE OFFERS (public, cached)
// ==========================================

app.use(
    `/api/${env.API_VERSION}/promotions`,
    publicCache({ ttlMs: 60 * 1000 }),
    promotionRoutes
);

// ==========================================
// CUSTOMISE PAGE: PRICING AND BAMBU STUDIO SLICING (public)
// ==========================================

app.use(
    `/api/${env.API_VERSION}/custom-print`,
    customPrintRoutes
);

// ==========================================
// CUSTOMER CUSTOM PRINT REQUESTS
// ==========================================

app.use(
    `/api/${env.API_VERSION}/service-requests`,
    serviceRequestRoutes
);

// ==========================================
// PUBLIC CATALOGUE CACHE (anonymous GETs only)
// ==========================================

app.use(`/api/${env.API_VERSION}/products`, publicCache({ ttlMs: 60 * 1000 }));

// ==========================================
// PRODUCT REVIEWS
// ==========================================

app.use(
    `/api/${env.API_VERSION}/products`,
    productReviewRoutes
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





