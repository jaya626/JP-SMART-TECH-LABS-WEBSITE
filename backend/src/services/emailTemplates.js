// ==========================================
// EMAIL TEMPLATES
// Each template returns { subject, html, text }. User-supplied values
// are always escaped before they are placed in the HTML.
// ==========================================

const BRAND = "JP SMART TECH LABS";
const ACCENT = "#542177";

const escapeHtml = (value) =>
    String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");

const firstName = (fullName) =>
    String(fullName || "").trim().split(/\s+/)[0] || "there";

const button = (label, link) => `
    <table role="presentation" cellspacing="0" cellpadding="0" style="margin:28px 0;">
        <tr>
            <td style="border-radius:10px;background:${ACCENT};">
                <a href="${escapeHtml(link)}"
                   style="display:inline-block;padding:14px 28px;font-weight:600;font-size:15px;color:#ffffff;text-decoration:none;border-radius:10px;">
                    ${escapeHtml(label)}
                </a>
            </td>
        </tr>
    </table>`;

const ACCOUNT_FOOTER =
    `You received this email because of activity on your ${BRAND} account.
                        If this wasn't you, you can safely ignore it.`;

const layout = ({ preheader, body, footer = ACCOUNT_FOOTER }) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${BRAND}</title>
</head>
<body style="margin:0;padding:0;background:#f4f6f8;font-family:Arial,Helvetica,sans-serif;color:#1f2933;">
<span style="display:none;max-height:0;overflow:hidden;">${escapeHtml(preheader)}</span>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4f6f8;padding:32px 12px;">
    <tr>
        <td align="center">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0"
                   style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden;">
                <tr>
                    <td style="background:#381052;padding:22px 32px;color:#ffa239;font-weight:700;letter-spacing:1px;font-size:15px;">
                        ${BRAND}
                    </td>
                </tr>
                <tr>
                    <td style="padding:32px;font-size:15px;line-height:1.6;">
                        ${body}
                    </td>
                </tr>
                <tr>
                    <td style="padding:20px 32px;background:#f9fafb;font-size:12px;color:#6b7280;line-height:1.5;">
                        ${footer}
                    </td>
                </tr>
            </table>
        </td>
    </tr>
</table>
</body>
</html>`;

// ==========================================
// VERIFY EMAIL
// ==========================================

const verification = ({ fullName, link }) => ({
    subject: `Verify your email for ${BRAND}`,
    html: layout({
        preheader: "Confirm your email address to activate your account.",
        body: `
            <h1 style="margin:0 0 12px;font-size:22px;">Confirm your email</h1>
            <p style="margin:0 0 12px;">Hi ${escapeHtml(firstName(fullName))},</p>
            <p style="margin:0;">Thanks for creating an account. Please confirm your email address to activate it.</p>
            ${button("Verify email address", link)}
            <p style="margin:0 0 8px;font-size:13px;color:#6b7280;">This link works once and expires after a short time. If the button doesn't work, copy this address into your browser:</p>
            <p style="margin:0;font-size:12px;word-break:break-all;color:${ACCENT};">${escapeHtml(link)}</p>`
    }),
    text:
        `Hi ${firstName(fullName)},\n\n` +
        `Thanks for creating an account with ${BRAND}. Confirm your email address here:\n${link}\n\n` +
        "This link works once and expires after a short time. If you didn't sign up, ignore this email."
});

// ==========================================
// WELCOME
// ==========================================

const welcome = ({ fullName, shopLink, accountLink }) => ({
    subject: `Welcome to ${BRAND}!`,
    html: layout({
        preheader: "Your account is ready.",
        body: `
            <h1 style="margin:0 0 12px;font-size:22px;">Welcome, ${escapeHtml(firstName(fullName))}!</h1>
            <p style="margin:0 0 12px;">Your email is verified and your account is ready.</p>
            <p style="margin:0;">Explore 3D printed products, request custom prints and track every order from your account.</p>
            ${button("Start shopping", shopLink)}
            <p style="margin:0;font-size:13px;color:#6b7280;">Manage your addresses, orders and wishlist any time from
                <a href="${escapeHtml(accountLink)}" style="color:${ACCENT};">your account</a>.</p>`
    }),
    text:
        `Welcome, ${firstName(fullName)}!\n\n` +
        `Your ${BRAND} account is ready.\n\nStart shopping: ${shopLink}\nYour account: ${accountLink}`
});

// ==========================================
// PASSWORD RESET
// ==========================================

const passwordReset = ({ fullName, link, validMinutes }) => ({
    subject: `Reset your ${BRAND} password`,
    html: layout({
        preheader: "Use this link to choose a new password.",
        body: `
            <h1 style="margin:0 0 12px;font-size:22px;">Reset your password</h1>
            <p style="margin:0 0 12px;">Hi ${escapeHtml(firstName(fullName))},</p>
            <p style="margin:0;">We received a request to reset your password. Choose a new one with the button below.</p>
            ${button("Choose a new password", link)}
            <p style="margin:0 0 8px;font-size:13px;color:#6b7280;">This link works once and expires in ${validMinutes} minutes. If you didn't ask for this, ignore this email: your password stays the same.</p>
            <p style="margin:0;font-size:12px;word-break:break-all;color:${ACCENT};">${escapeHtml(link)}</p>`
    }),
    text:
        `Hi ${firstName(fullName)},\n\n` +
        `Reset your ${BRAND} password here:\n${link}\n\n` +
        `This link works once and expires in ${validMinutes} minutes. If you didn't ask for this, ignore this email.`
});

// ==========================================
// GENERIC NOTIFICATION
// ==========================================

// unsubscribeLink: offers only. Order and account emails can't be stopped.
const notification = ({ fullName, subject, heading, message, actionLabel, actionLink, unsubscribeLink }) => ({
    subject: subject || `An update from ${BRAND}`,
    html: layout({
        preheader: heading || subject || "",
        body: `
            <h1 style="margin:0 0 12px;font-size:22px;">${escapeHtml(heading || subject)}</h1>
            <p style="margin:0 0 12px;">Hi ${escapeHtml(firstName(fullName))},</p>
            ${String(message || "")
                .split(/\n{2,}/)
                .map((paragraph) => `<p style="margin:0 0 12px;">${escapeHtml(paragraph).replace(/\n/g, "<br>")}</p>`)
                .join("")}
            ${actionLabel && actionLink ? button(actionLabel, actionLink) : ""}`,
        ...(unsubscribeLink ? {
            footer: `You get offers because you have a ${BRAND} account.
                <a href="${escapeHtml(unsubscribeLink)}" style="color:#6b7280;">Stop offer emails</a>.`
        } : {})
    }),
    text:
        `Hi ${firstName(fullName)},\n\n${message || ""}` +
        (actionLabel && actionLink ? `\n\n${actionLabel}: ${actionLink}` : "") +
        (unsubscribeLink ? `\n\nStop offer emails: ${unsubscribeLink}` : "")
});

module.exports = {
    escapeHtml,
    verification,
    passwordReset,
    welcome,
    notification
};
