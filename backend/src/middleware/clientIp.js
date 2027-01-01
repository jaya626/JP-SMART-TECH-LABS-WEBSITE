// ==========================================
// THE VISITOR'S REAL ADDRESS
// On Render every request passes through Cloudflare and Render's own proxies,
// and how many of them add themselves to X-Forwarded-For can vary. Counting
// hops then gives a proxy's address, which many visitors share: they would
// share one rate limit, and a few wrong passwords could lock everyone out.
// Cloudflare always sets CF-Connecting-IP itself (a value sent by the visitor
// is replaced), so there it is the address to trust.
//
// Render sets RENDER=true. Anywhere else the header could be forged, so it is
// ignored and Express's "trust proxy" setting decides.
// ==========================================

const net = require("net");

const clientIp = (req, res, next) => {
    if (process.env.RENDER === "true") {
        const address = req.get("cf-connecting-ip")?.trim();
        if (address && net.isIP(address)) {
            Object.defineProperty(req, "ip", { value: address, configurable: true });
        }
    }

    next();
};

module.exports = clientIp;
