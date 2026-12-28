// ==========================================
// CSRF PROTECTION FOR COOKIE SESSIONS
// Browsers attach cookies automatically, so a state-changing request that
// relies on the session cookie must also prove it came from our own pages:
//   1. Origin: when the browser sends one, it must be one of our sites.
//   2. Double submit: the X-CSRF-Token header must equal the HttpOnly
//      jp_csrf cookie. Another site can make a browser send the cookie but
//      cannot read or set the header value.
// SameSite=Lax on the cookies is a third, independent layer.
// Requests with an explicit Bearer header carry no ambient credentials and
// are not affected. Sign-in routes need no token (there is no session yet),
// and logout and refresh only end or rotate the caller's own session.
// ==========================================

const crypto = require("crypto");

const { CSRF_COOKIE, CSRF_HEADER, readCookies, hasSessionCookie } = require("../config/cookies");

const { bearerToken } = require("../utils/session");

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

const NO_TOKEN_NEEDED = [
    /\/auth\/(login|register|verify-email|resend-verification|forgot-password|reset-password|refresh|logout)$/,
    /\/auth\/google\/(start|callback)$/
];

const sameToken = (a, b) => {
    const left = Buffer.from(String(a));
    const right = Buffer.from(String(b));
    return left.length === right.length && crypto.timingSafeEqual(left, right);
};

const refuse = (res) =>
    res.status(403).json({
        success: false,
        code: "CSRF_FAILED",
        message: "Security check failed. Refresh the page and try again."
    });

const csrfProtection = ({ isAllowedOrigin }) => (req, res, next) => {
    if (SAFE_METHODS.has(req.method)) return next();

    const origin = req.get("origin");
    if (origin && !isAllowedOrigin(origin)) return refuse(res);

    if (bearerToken(req) || !hasSessionCookie(req)) return next();
    if (NO_TOKEN_NEEDED.some((pattern) => pattern.test(req.path))) return next();

    const cookie = readCookies(req)[CSRF_COOKIE];
    const header = req.get(CSRF_HEADER);

    if (!cookie || !header || !sameToken(cookie, header)) return refuse(res);

    return next();
};

module.exports = { csrfProtection };
