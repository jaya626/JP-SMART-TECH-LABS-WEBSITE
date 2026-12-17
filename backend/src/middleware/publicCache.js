// ==========================================
// SHORT-LIVED CACHE FOR PUBLIC CATALOGUE READS
// Product, category, material and review lists are the same for every
// visitor, and each database round trip is slow (far-away region), so
// anonymous GET responses are kept for a short time. Any successful write
// (seller changes, new orders, reviews) clears the cache so changes show
// up straight away.
// ==========================================

const DEFAULT_TTL_MS = 30 * 1000;
const MAX_ENTRIES = 500;

const entries = new Map();

const clearPublicCache = () => entries.clear();

const publicCache = ({ ttlMs = DEFAULT_TTL_MS } = {}) => (req, res, next) => {
    // Signed-in requests may differ per user: never cached.
    if (req.method !== "GET" || req.headers.authorization) {
        return next();
    }

    const key = req.originalUrl;
    const hit = entries.get(key);

    if (hit && hit.expires > Date.now()) {
        res.set("X-Cache", "HIT");
        return res.status(200).json(hit.body);
    }

    entries.delete(key);

    const json = res.json.bind(res);
    res.json = (body) => {
        if (res.statusCode === 200) {
            if (entries.size >= MAX_ENTRIES) {
                entries.delete(entries.keys().next().value);
            }
            entries.set(key, { body, expires: Date.now() + ttlMs });
        }
        res.set("X-Cache", "MISS");
        return json(body);
    };

    next();
};

// Writes that never change catalogue data (slicing an STL for a price).
const READ_ONLY_POSTS = [/\/custom-print\/slice$/];

// Clears the cache after any successful write anywhere in the API.
const clearCacheOnWrite = (req, res, next) => {
    const readOnly = READ_ONLY_POSTS.some((pattern) => pattern.test(req.path));

    if (!readOnly && req.method !== "GET" && req.method !== "HEAD" && req.method !== "OPTIONS") {
        res.on("finish", () => {
            if (res.statusCode < 400) clearPublicCache();
        });
    }

    next();
};

module.exports = { publicCache, clearCacheOnWrite, clearPublicCache };
