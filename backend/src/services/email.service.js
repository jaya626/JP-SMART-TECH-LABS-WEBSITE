const env = require("../config/env");
const ApiError = require("../utils/ApiError");
const templates = require("./emailTemplates");

// ==========================================
// RESEND EMAIL DELIVERY
// Sends through the Resend HTTP API (https://resend.com/docs/api-reference).
// Every email the backend sends (verification, welcome, notifications)
// goes through sendEmail so delivery and error handling live in one place.
// ==========================================

const RESEND_ENDPOINT = "https://api.resend.com/emails";
const REQUEST_TIMEOUT_MS = 10000;

const isEmailConfigured = () =>
    Boolean(env.RESEND_API_KEY && env.EMAIL_FROM);

const frontendUrl = (path) =>
    `${env.FRONTEND_URL.replace(/\/$/, "")}${path}`;

const sendEmail = async ({ to, subject, html, text, idempotencyKey }) => {
    if (!isEmailConfigured()) {
        throw new ApiError(503, "Email service is not configured");
    }

    const headers = {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json"
    };

    if (idempotencyKey) {
        headers["Idempotency-Key"] = idempotencyKey;
    }

    let response;

    try {
        response = await fetch(RESEND_ENDPOINT, {
            method: "POST",
            headers,
            body: JSON.stringify({
                from: env.EMAIL_FROM,
                to: Array.isArray(to) ? to : [to],
                subject,
                html,
                text,
                ...(env.EMAIL_REPLY_TO ? { reply_to: env.EMAIL_REPLY_TO } : {})
            }),
            signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
        });
    } catch (error) {
        console.error("[EMAIL] Resend request failed:", error.message);
        throw new ApiError(502, "Unable to send email right now", {
            reason: "unavailable"
        });
    }

    const body = await response.json().catch(() => ({}));

    if (!response.ok) {
        const reason = classifyRejection(response.status, body);

        // Development only: the Resend sandbox sender (onboarding@resend.dev)
        // delivers only to the Resend account owner. Print the email in the
        // server console instead, so sign-up can still be tested.
        if (reason === "sender_not_allowed" && env.NODE_ENV === "development") {
            logUndeliveredEmail({ to, subject, text });
            return { id: null, deliveredToConsole: true };
        }

        // Never log the recipient list or message body, only the reason.
        console.error(
            "[EMAIL] Resend rejected the email:",
            response.status,
            body?.name || "",
            body?.message || ""
        );

        if (reason === "sender_not_allowed") {
            console.error(
                "[EMAIL] Fix: verify your domain at https://resend.com/domains and set EMAIL_FROM to an address on it."
            );
        }

        throw new ApiError(502, "Unable to send email right now", { reason });
    }

    return { id: body.id };
};

// Resend answers 403 when the sender may not email this recipient (sandbox
// sender or unverified domain) and 422 when the recipient address is invalid.
const classifyRejection = (status, body) => {
    const text = `${body?.name || ""} ${body?.message || ""}`.toLowerCase();

    if (status === 403 && /domain|testing emails|own email/.test(text)) {
        return "sender_not_allowed";
    }

    if (status === 422 && /`to`|to field|recipient/.test(text)) {
        return "invalid_recipient";
    }

    return "unavailable";
};

const logUndeliveredEmail = ({ to, subject, text }) => {
    console.warn(
        [
            "",
            "========== EMAIL NOT SENT (development) ==========",
            "Resend's test sender can only email your own Resend account.",
            "Verify a domain at https://resend.com/domains to email customers.",
            `To:      ${Array.isArray(to) ? to.join(", ") : to}`,
            `Subject: ${subject}`,
            "",
            text,
            "==================================================",
            ""
        ].join("\n")
    );
};

// ==========================================
// TRANSACTIONAL EMAILS
// ==========================================

const sendVerificationEmail = ({ to, fullName, tokenHash, type }) => {
    const link = frontendUrl(
        `/verify-email?token=${encodeURIComponent(tokenHash)}&type=${encodeURIComponent(type)}`
    );

    return sendEmail({
        to,
        ...templates.verification({ fullName, link })
    });
};

const sendPasswordResetEmail = ({ to, fullName, tokenHash, validMinutes }) =>
    sendEmail({
        to,
        ...templates.passwordReset({
            fullName,
            validMinutes,
            link: frontendUrl(`/reset-password?token=${encodeURIComponent(tokenHash)}`)
        })
    });

const sendWelcomeEmail = ({ to, fullName, userId }) =>
    sendEmail({
        to,
        idempotencyKey: userId ? `welcome-${userId}` : undefined,
        ...templates.welcome({
            fullName,
            shopLink: frontendUrl("/shop"),
            accountLink: frontendUrl("/customer-account")
        })
    });

// General-purpose notification (order updates, quotes, announcements).
const sendNotificationEmail = ({ to, fullName, subject, heading, message, actionLabel, actionPath }) =>
    sendEmail({
        to,
        ...templates.notification({
            fullName,
            subject,
            heading,
            message,
            actionLabel,
            actionLink: actionPath ? frontendUrl(actionPath) : null
        })
    });

// ==========================================
// OFFERS TO MANY CUSTOMERS
// One request carries up to 100 emails. If Resend refuses a group because
// of one bad address, its emails are sent one by one.
// ==========================================

const BATCH_SIZE = 100;
// Resend allows 10 requests a second.
const pause = () => new Promise((resolve) => setTimeout(resolve, 150));

const postBatch = (emails, idempotencyKey) =>
    fetch(`${RESEND_ENDPOINT}/batch`, {
        method: "POST",
        headers: {
            Authorization: `Bearer ${env.RESEND_API_KEY}`,
            "Content-Type": "application/json",
            "Idempotency-Key": idempotencyKey
        },
        body: JSON.stringify(emails),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS * 2)
    });

// people: [{ to, fullName, unsubscribePath, oneClickUrl }]. Returns how many
// emails Resend accepted; a problem is logged, never thrown.
const sendOfferEmails = async ({ id, title, message, actionLabel, path }, people) => {
    const emails = people.map(({ to, fullName, unsubscribePath, oneClickUrl }) => ({
        from: env.EMAIL_FROM,
        to: [to],
        ...templates.notification({
            fullName,
            subject: title,
            heading: title,
            message,
            actionLabel,
            actionLink: frontendUrl(path),
            unsubscribeLink: frontendUrl(unsubscribePath)
        }),
        ...(env.EMAIL_REPLY_TO ? { reply_to: env.EMAIL_REPLY_TO } : {}),
        headers: {
            "List-Unsubscribe": `<${oneClickUrl}>`,
            "List-Unsubscribe-Post": "List-Unsubscribe=One-Click"
        }
    }));

    let sent = 0;
    try {
        for (let start = 0; start < emails.length; start += BATCH_SIZE) {
            const group = emails.slice(start, start + BATCH_SIZE);
            const response = await postBatch(group, `offer-${id}-${start}`);

            if (response.ok) {
                sent += group.length;
            } else if ([400, 422].includes(response.status) && group.length > 1) {
                for (const [index, email] of group.entries()) {
                    await pause();
                    const single = await postBatch([email], `offer-${id}-${start}-${index}`);
                    if (single.ok) sent += 1;
                }
            } else {
                // Daily limit reached, or the sender is not allowed: the
                // other groups would be refused too.
                const body = await response.json().catch(() => ({}));
                console.error("[EMAIL] Offer emails refused:", response.status, body?.name || "", body?.message || "");
                break;
            }
            await pause();
        }
    } catch (error) {
        console.error("[EMAIL] Offer emails stopped:", error.message);
    }
    return sent;
};

module.exports = {
    sendOfferEmails,
    isEmailConfigured,
    sendEmail,
    sendVerificationEmail,
    sendPasswordResetEmail,
    sendWelcomeEmail,
    sendNotificationEmail
};
