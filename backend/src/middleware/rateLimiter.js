
const { rateLimit } = require("express-rate-limit");

// General API rate limiter
const apiRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    limit: 100, // Maximum 100 requests per IP per window

    standardHeaders: "draft-8",
    legacyHeaders: false,

    message: {
        success: false,
        message: "Too many requests. Please try again later.",
        statusCode: 429
    }
});

module.exports = {
    apiRateLimiter
};
