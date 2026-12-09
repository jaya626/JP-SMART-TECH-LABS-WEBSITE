
const dotenv = require("dotenv");
const path = require("path");

// Load environment variables from backend/.env
dotenv.config({
    path: path.resolve(__dirname, "../../.env")
});

const env = {
    PORT: Number(process.env.PORT) || 5000,
    NODE_ENV: process.env.NODE_ENV || "development",
    API_VERSION: process.env.API_VERSION || "v1",

    FRONTEND_URL:
        process.env.FRONTEND_URL || "http://localhost:5173",

    // Supabase configuration
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,

    // Razorpay configuration
    RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID,
    RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET,
    RAZORPAY_WEBHOOK_SECRET: process.env.RAZORPAY_WEBHOOK_SECRET,

    // Resend email (verification, welcome and notification emails).
    // When RESEND_API_KEY is missing, Supabase sends its own verification email.
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    EMAIL_FROM: process.env.EMAIL_FROM,
    EMAIL_REPLY_TO: process.env.EMAIL_REPLY_TO,

    // Cloudflare Turnstile (optional: login CAPTCHA is enforced only when set)
    TURNSTILE_SECRET_KEY: process.env.TURNSTILE_SECRET_KEY
};

module.exports = env;
