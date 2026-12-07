const env = require("../config/env");
const ApiError = require("./ApiError");

const TURNSTILE_VERIFY_URL =
    "https://challenges.cloudflare.com/turnstile/v0/siteverify";

const VERIFY_TIMEOUT_MS = 8000;

// ==========================================
// VERIFY CLOUDFLARE TURNSTILE TOKEN
// Enforced only when TURNSTILE_SECRET_KEY is configured.
// ==========================================

const verifyTurnstileToken = async (token, remoteIp) => {
    if (!env.TURNSTILE_SECRET_KEY) return;

    if (!token) {
        throw new ApiError(400, "Please complete the security verification");
    }

    const body = new URLSearchParams({
        secret: env.TURNSTILE_SECRET_KEY,
        response: token
    });

    if (remoteIp) body.append("remoteip", remoteIp);

    let result;

    try {
        const response = await fetch(TURNSTILE_VERIFY_URL, {
            method: "POST",
            body,
            signal: AbortSignal.timeout(VERIFY_TIMEOUT_MS)
        });

        result = await response.json();
    } catch (error) {
        if (process.env.NODE_ENV !== "production") {
            console.error("[TURNSTILE VERIFY ERROR]:", error.message);
        }

        throw new ApiError(
            503,
            "Security verification is temporarily unavailable. Please try again."
        );
    }

    if (!result?.success) {
        throw new ApiError(
            400,
            "Security verification failed. Please try again."
        );
    }
};

module.exports = { verifyTurnstileToken };
