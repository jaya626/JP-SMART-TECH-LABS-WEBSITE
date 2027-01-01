const env = require("../config/env");
const ApiError = require("../utils/ApiError");

// ==========================================
// TELEGRAM DELIVERY (Telegram Bot API)
// A bot can only write to someone who pressed Start in its chat. The seller
// opens the bot with a one-time code, and the chat that sent that code is
// the one that gets the alerts. Setup steps: backend/TELEGRAM_SETUP.md
// ==========================================

const REQUEST_TIMEOUT_MS = 10000;

const isTelegramConfigured = () => Boolean(env.TELEGRAM_BOT_TOKEN);

// The address holds the bot token, so it is never logged or shown.
const call = async (method, payload = {}) => {
    if (!isTelegramConfigured()) throw new ApiError(503, "Telegram is not connected yet");

    let response;
    try {
        response = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
        });
    } catch (error) {
        console.error(`[TELEGRAM] ${method} failed:`, error.name);
        throw new ApiError(502, "Unable to reach Telegram right now");
    }

    const body = await response.json().catch(() => ({}));
    if (!response.ok || !body.ok) {
        const reason = String(body.description || `status ${response.status}`).slice(0, 200);
        console.error(`[TELEGRAM] ${method} refused:`, reason);
        throw new ApiError(502, `Telegram refused the request: ${reason}`);
    }
    return body.result;
};

// The bot's name for its t.me link; null when Telegram can't be reached or
// doesn't accept the token.
let bot = { token: null, username: null };
const getBotUsername = async () => {
    if (!isTelegramConfigured()) return null;
    if (bot.token !== env.TELEGRAM_BOT_TOKEN) {
        try {
            const { username } = await call("getMe");
            bot = { token: env.TELEGRAM_BOT_TOKEN, username };
        } catch {
            return null;
        }
    }
    return bot.username;
};

// The private chat that pressed Start with this code.
const findChat = async (code) => {
    const updates = await call("getUpdates", { offset: -100, timeout: 0, allowed_updates: ["message"] });
    const message = updates
        .map((update) => update.message)
        .find((item) => item?.chat?.type === "private" && item.text === `/start ${code}`);

    if (!message) {
        throw new ApiError(409, "Open the bot with the button above and press Start in Telegram, then try again");
    }

    const { id, first_name: first, last_name: last, username } = message.chat;
    return {
        chatId: String(id),
        name: [first, last].filter(Boolean).join(" ").slice(0, 100) || username || "Telegram"
    };
};

const sendTelegramAlert = async ({ chatId, title, message, actionLabel, actionPath }) => {
    const link = actionPath ? `\n\n${actionLabel}: ${env.FRONTEND_URL}${actionPath}` : "";
    // Plain text: names and subjects typed by customers are shown as typed.
    await call("sendMessage", {
        chat_id: chatId,
        text: `${title}\n\n${String(message).slice(0, 3000)}${link}`,
        link_preview_options: { is_disabled: true }
    });
};

module.exports = { isTelegramConfigured, getBotUsername, findChat, sendTelegramAlert };
