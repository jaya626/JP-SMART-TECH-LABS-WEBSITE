
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");

// ==========================================
// CONFIGURATION
// ==========================================

const env = require("./config/env");

// ==========================================
// MIDDLEWARE IMPORTS
// ==========================================

const notFound = require("./middleware/notFound");
const errorHandler = require("./middleware/errorHandler");
const { apiRateLimiter } = require("./middleware/rateLimiter");

// ==========================================
// INITIALIZE EXPRESS
// ==========================================

const app = express();

// ==========================================
// 1. SECURITY MIDDLEWARE
// ==========================================

app.use(helmet());

// ==========================================
// 2. CORS CONFIGURATION
// ==========================================

app.use(
    cors({
        origin: env.FRONTEND_URL,
        credentials: true,
        methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allowedHeaders: ["Content-Type", "Authorization"]
    })
);

// ==========================================
// 3. REQUEST LOGGING
// ==========================================

app.use(
    morgan(
        env.NODE_ENV === "production"
            ? "combined"
            : "dev"
    )
);

// ==========================================
// 4. BODY PARSING
// ==========================================

app.use(express.json({ limit: "1mb" }));

app.use(
    express.urlencoded({
        extended: true,
        limit: "1mb"
    })
);

// ==========================================
// 5. ROOT ENDPOINT
// ==========================================

app.get("/", (req, res) => {
    res.status(200).json({
        success: true,
        message: "Welcome to JP SMART TECH LABS API",
        status: "Backend is running successfully"
    });
});

// ==========================================
// 6. HEALTH CHECK ENDPOINT
// ==========================================

app.get(`/api/${env.API_VERSION}/health`, (req, res) => {
    res.status(200).json({
        success: true,
        message: "JP SMART TECH LABS API is healthy"
    });
});

// ==========================================
// 7. API RATE LIMITING
// ==========================================

app.use(`/api/${env.API_VERSION}`, (req, res, next) => {
    // Exclude health checks from rate limiting
    if (req.path === "/health") {
        return next();
    }

    return apiRateLimiter(req, res, next);
});

// ==========================================
// 8. 404 NOT FOUND MIDDLEWARE
// ==========================================

app.use(notFound);

// ==========================================
// 9. CENTRALIZED ERROR HANDLER
// ==========================================

app.use(errorHandler);

// ==========================================
// EXPORT APPLICATION
// ==========================================

module.exports = app;
