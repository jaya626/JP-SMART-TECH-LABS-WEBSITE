
const dotenv = require("dotenv");
const path = require("path");

// Load environment variables from backend/.env
dotenv.config({
    path: path.resolve(__dirname, "../../.env")
});

// FRONTEND_URL may hold several sites, comma separated. The first one is
// the main site, used for links in emails and auth redirects.
const frontendOrigins = (process.env.FRONTEND_URL || "http://localhost:5173")
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);

const env = {
    PORT: Number(process.env.PORT) || 5000,
    NODE_ENV: process.env.NODE_ENV || "development",
    API_VERSION: process.env.API_VERSION || "v1",

    FRONTEND_URL: frontendOrigins[0] || "http://localhost:5173",
    FRONTEND_ORIGINS: frontendOrigins,

    // Supabase configuration
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,

    // Razorpay configuration
    RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID,
    RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET,
    RAZORPAY_WEBHOOK_SECRET: process.env.RAZORPAY_WEBHOOK_SECRET,

    // Google sign-in on our own domain (optional, see backend/GOOGLE_SETUP.md).
    // Without both, Google sign-in goes through the Supabase address.
    GOOGLE_CLIENT_ID: (process.env.GOOGLE_CLIENT_ID || "").trim(),
    GOOGLE_CLIENT_SECRET: (process.env.GOOGLE_CLIENT_SECRET || "").trim(),

    // Resend email (verification, welcome and notification emails).
    // When RESEND_API_KEY is missing, Supabase sends its own verification email.
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    EMAIL_FROM: process.env.EMAIL_FROM,
    EMAIL_REPLY_TO: process.env.EMAIL_REPLY_TO,

    // Telegram alerts for the seller (optional, see backend/TELEGRAM_SETUP.md).
    TELEGRAM_BOT_TOKEN: process.env.TELEGRAM_BOT_TOKEN,

    // WhatsApp alerts for the seller (optional, see backend/WHATSAPP_SETUP.md).
    WHATSAPP_ACCESS_TOKEN: process.env.WHATSAPP_ACCESS_TOKEN,
    WHATSAPP_PHONE_NUMBER_ID: process.env.WHATSAPP_PHONE_NUMBER_ID,
    WHATSAPP_TEMPLATE: process.env.WHATSAPP_TEMPLATE || "seller_alert",
    WHATSAPP_TEMPLATE_LANGUAGE: process.env.WHATSAPP_TEMPLATE_LANGUAGE || "en",
    WHATSAPP_API_VERSION: process.env.WHATSAPP_API_VERSION || "v26.0",

    // Number of proxy hops in front of the API (hosting load balancer).
    // Defaults to 1 in production, 0 otherwise.
    TRUST_PROXY:
        process.env.TRUST_PROXY !== undefined && process.env.TRUST_PROXY !== ""
            ? Number(process.env.TRUST_PROXY)
            : undefined,

    // Requests per visitor per 15 minutes across the API (default 600).
    API_RATE_LIMIT_MAX: Number(process.env.API_RATE_LIMIT_MAX) > 0
        ? Number(process.env.API_RATE_LIMIT_MAX)
        : 600,

    // Cloudflare Turnstile (optional: login CAPTCHA is enforced only when set)
    TURNSTILE_SECRET_KEY: process.env.TURNSTILE_SECRET_KEY,

    // Bambu Studio slicer for the customise page (optional). When the path
    // is missing the page falls back to a browser estimate.
    //   BAMBU_STUDIO_PATH    full path to the bambu-studio program
    //   BAMBU_PROFILE_DIR    folder with profiles.json and the exported presets
    //   BAMBU_STUDIO_WRAPPER optional program to run it through (xvfb-run on Linux)
    //   SLICER_TIMEOUT_MS    longest time one slice may take (default 4 minutes)
    //   SLICER_CONCURRENCY   slices run at the same time (default 1)
    BAMBU_STUDIO_PATH: process.env.BAMBU_STUDIO_PATH || "",
    BAMBU_PROFILE_DIR: process.env.BAMBU_PROFILE_DIR
        || path.resolve(__dirname, "../../slicer-profiles"),
    BAMBU_STUDIO_WRAPPER: process.env.BAMBU_STUDIO_WRAPPER || "",
    SLICER_TIMEOUT_MS: Number(process.env.SLICER_TIMEOUT_MS) > 0
        ? Number(process.env.SLICER_TIMEOUT_MS)
        : 4 * 60 * 1000,
    SLICER_CONCURRENCY: Math.min(4, Math.max(1, Number(process.env.SLICER_CONCURRENCY) || 1))
};

module.exports = env;
