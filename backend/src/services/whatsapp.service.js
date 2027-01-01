const env = require("../config/env");
const ApiError = require("../utils/ApiError");

// ==========================================
// WHATSAPP DELIVERY (Meta WhatsApp Cloud API)
// WhatsApp only lets a business start a chat with a template Meta has
// approved. Ours (WHATSAPP_TEMPLATE, default "seller_alert") has two
// variables in its body: {{1}} the title and {{2}} the details.
// Setup steps: backend/WHATSAPP_SETUP.md
// ==========================================

const REQUEST_TIMEOUT_MS = 10000;

const isWhatsAppConfigured = () =>
    Boolean(env.WHATSAPP_ACCESS_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID);

// "98765 43210" -> "+919876543210". Returns "" for an empty value and null
// when it is not a phone number. Ten digits are taken as an Indian number.
const normalizeWhatsAppNumber = (value) => {
    const typed = String(value ?? "").replace(/[\s()-]/g, "");
    if (!typed) return "";
    if (/^0?[6-9]\d{9}$/.test(typed)) return `+91${typed.slice(-10)}`;
    if (/^91[6-9]\d{9}$/.test(typed)) return `+${typed}`;
    return /^\+[1-9]\d{7,14}$/.test(typed) ? typed : null;
};

// Template variables must be one line of text and cannot be empty.
const variable = (value, max) => {
    const line = String(value ?? "")
        .replace(/\s*\n+\s*/g, ", ")
        .replace(/\s+/g, " ")
        .trim();
    return (line.length > max ? `${line.slice(0, max - 1)}…` : line) || "-";
};

const sendWhatsAppAlert = async ({ to, title, message }) => {
    if (!isWhatsAppConfigured()) {
        throw new ApiError(503, "WhatsApp is not connected yet");
    }

    let response;

    try {
        response = await fetch(
            `https://graph.facebook.com/${env.WHATSAPP_API_VERSION}/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`,
            {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}`,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    messaging_product: "whatsapp",
                    to: to.replace(/^\+/, ""),
                    type: "template",
                    template: {
                        name: env.WHATSAPP_TEMPLATE,
                        language: { code: env.WHATSAPP_TEMPLATE_LANGUAGE },
                        components: [
                            {
                                type: "body",
                                parameters: [
                                    { type: "text", text: variable(title, 120) },
                                    { type: "text", text: variable(message, 600) }
                                ]
                            }
                        ]
                    }
                }),
                signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
            }
        );
    } catch (error) {
        console.error("[WHATSAPP] Request failed:", error.message);
        throw new ApiError(502, "Unable to reach WhatsApp right now");
    }

    const body = await response.json().catch(() => ({}));

    if (!response.ok) {
        // Meta's reason (wrong template name, expired token...) is for the
        // seller who sets this up; it never holds the message or the token.
        const reason = String(body?.error?.message || `status ${response.status}`).slice(0, 200);
        console.error("[WHATSAPP] Message refused:", body?.error?.code || response.status, reason);
        throw new ApiError(502, `WhatsApp refused the message: ${reason}`);
    }

    return { id: body?.messages?.[0]?.id || null };
};

module.exports = { isWhatsAppConfigured, normalizeWhatsAppNumber, sendWhatsAppAlert };
