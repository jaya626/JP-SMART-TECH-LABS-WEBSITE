// ==========================================
// SESSION COOKIE NAMES AND OPTIONS
// The browser keeps the Supabase session in HttpOnly cookies set by this
// API: page scripts can never read the tokens. The CSRF token is returned
// in the sign-in answer and must be echoed in a header on every
// state-changing request; the server compares it with its own HttpOnly copy
// in a cookie (double-submit check, see middleware/csrf.js). It is sent in
// the body because the site (www) cannot read cookies of the API's host.
// ==========================================

const env = require("./env");

const ACCESS_COOKIE = "jp_at";
const REFRESH_COOKIE = "jp_rt";
const CSRF_COOKIE = "jp_csrf";
const CSRF_HEADER = "x-csrf-token";

const isProduction = env.NODE_ENV === "production";

// "Keep me signed in" (on unless the visitor unticks it) keeps the refresh
// cookie this long after the last visit; otherwise it lasts until the
// browser closes. Supabase refresh tokens are single use and
// rotate on every refresh, so a stolen old one stops working.
const REMEMBER_DAYS = Number(env.SESSION_REMEMBER_DAYS) || 180;

const base = () => ({
    httpOnly: true,
    // Browsers only send Secure cookies over HTTPS; localhost is http.
    secure: isProduction,
    // The site and the API share jpsmarttechlabs.com, so Lax is enough and
    // still blocks the cookies on cross-site POSTs, iframes and images.
    sameSite: "lax",
    // COOKIE_DOMAIN=.jpsmarttechlabs.com lets www and api share them.
    // Unset on localhost (host-only cookie).
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {})
});

// Without "remember me" it is a browser-session cookie (gone when the
// browser closes); with it, it lasts as long as the token itself.
const accessCookieOptions = (expiresInSeconds, remember = true) => ({
    ...base(),
    path: "/",
    ...(remember ? { maxAge: Math.max(60, Number(expiresInSeconds) || 3600) * 1000 } : {})
});

// Sent only to the auth routes that need it (refresh and logout).
const refreshCookieOptions = (remember) => ({
    ...base(),
    path: `/api/${env.API_VERSION}/auth`,
    ...(remember ? { maxAge: REMEMBER_DAYS * 24 * 60 * 60 * 1000 } : {})
});

const csrfCookieOptions = (remember) => ({
    ...base(),
    path: "/",
    ...(remember ? { maxAge: REMEMBER_DAYS * 24 * 60 * 60 * 1000 } : {})
});

// clearCookie must repeat the path and domain the cookie was set with.
const clearOptions = (options) => {
    const { maxAge, expires, ...rest } = options;
    return rest;
};

// Minimal cookie header reader (no extra dependency).
const readCookies = (req) => {
    const header = req.headers?.cookie;
    if (!header) return {};
    return Object.fromEntries(
        header.split(";").map((part) => {
            const index = part.indexOf("=");
            if (index < 0) return [part.trim(), ""];
            const name = part.slice(0, index).trim();
            const raw = part.slice(index + 1).trim();
            try {
                return [name, decodeURIComponent(raw)];
            } catch {
                return [name, raw];
            }
        })
    );
};

const hasSessionCookie = (req) => {
    const cookies = readCookies(req);
    return Boolean(cookies[ACCESS_COOKIE] || cookies[REFRESH_COOKIE]);
};

module.exports = {
    ACCESS_COOKIE,
    REFRESH_COOKIE,
    CSRF_COOKIE,
    CSRF_HEADER,
    accessCookieOptions,
    refreshCookieOptions,
    csrfCookieOptions,
    clearOptions,
    readCookies,
    hasSessionCookie
};
