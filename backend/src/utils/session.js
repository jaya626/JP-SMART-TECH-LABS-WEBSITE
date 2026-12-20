// ==========================================
// SESSION COOKIES: SET, READ AND CLEAR
// ==========================================

const crypto = require("crypto");

const {
    ACCESS_COOKIE,
    REFRESH_COOKIE,
    CSRF_COOKIE,
    accessCookieOptions,
    refreshCookieOptions,
    csrfCookieOptions,
    clearOptions,
    readCookies
} = require("../config/cookies");

const bearerToken = (req) => {
    const header = req.headers.authorization;
    return header?.startsWith("Bearer ") ? header.substring(7).trim() || null : null;
};

// The caller's access token: an explicit Bearer header (password reset
// links, scripts) wins over the session cookie.
const getRequestToken = (req) => bearerToken(req) || readCookies(req)[ACCESS_COOKIE] || null;

const getRefreshCookie = (req) => readCookies(req)[REFRESH_COOKIE] || null;

const newCsrfToken = () => crypto.randomBytes(32).toString("base64url");

// Stores a Supabase session in HttpOnly cookies and returns what the page
// may see: when it expires and the CSRF token. Never the tokens themselves.
// A new CSRF token on every sign-in also rules out session fixation.
const issueSessionCookies = (res, session, { remember = false } = {}) => {
    const csrfToken = newCsrfToken();

    res.cookie(ACCESS_COOKIE, session.access_token, accessCookieOptions(session.expires_in, remember));
    res.cookie(REFRESH_COOKIE, session.refresh_token, refreshCookieOptions(remember));
    res.cookie(CSRF_COOKIE, csrfToken, csrfCookieOptions(remember));

    return {
        session: {
            expires_at: session.expires_at || null,
            expires_in: session.expires_in || null,
            token_type: session.token_type || "bearer"
        },
        csrfToken
    };
};

const clearSessionCookies = (res) => {
    res.clearCookie(ACCESS_COOKIE, clearOptions(accessCookieOptions(0)));
    res.clearCookie(REFRESH_COOKIE, clearOptions(refreshCookieOptions(false)));
    res.clearCookie(CSRF_COOKIE, clearOptions(csrfCookieOptions(false)));
};

// A service result { user, profile, session, ... } with the session moved
// into cookies. Results without a session (email still to verify) pass.
const withSessionCookies = (res, result, options) => {
    if (!result?.session?.access_token) return result;
    const { session, csrfToken } = issueSessionCookies(res, result.session, options);
    return { ...result, session, csrfToken };
};

module.exports = {
    bearerToken,
    getRequestToken,
    getRefreshCookie,
    issueSessionCookies,
    clearSessionCookies,
    withSessionCookies
};
