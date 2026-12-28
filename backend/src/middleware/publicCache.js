// ==========================================
// SHORT-LIVED CACHE FOR PUBLIC CATALOGUE READS
// Product, category, material, review and offer lists are the same for
// every visitor, and each database round trip is slow (far-away region), so
// anonymous GET responses are kept in memory (cache-aside). Any successful
// write that can change catalogue data (seller changes, orders, reviews)
// clears the cache so changes show up straight away.
//
// The API runs as one Render instance, so an in-process cache is shared by
// every visitor. Should it ever run several instances, swap the Map for a
// shared store (Redis) behind the same three functions.
// ==========================================

const { hasSessionCookie } = require("../config/cookies");

const DEFAULT_TTL_MS = 30 * 1000;
const MAX_ENTRIES = 500;
// Longest a request waits for an identical one already loading.
const WAIT_FOR_LOAD_MS = 10 * 1000;

const entries = new Map();
// key -> Promise of the body being loaded right now (stampede protection).
const loading = new Map();
const stats = { hits: 0, misses: 0, shared: 0, clears: 0 };

const clearPublicCache = () => {
    entries.clear();
    stats.clears += 1;
};

const cacheStats = () => {
    const lookups = stats.hits + stats.misses + stats.shared;
    return {
        entries: entries.size,
        hits: stats.hits,
        misses: stats.misses,
        sharedLoads: stats.shared,
        clears: stats.clears,
        hitRatio: lookups ? Number(((stats.hits + stats.shared) / lookups).toFixed(3)) : null
    };
};

const isSignedIn = (req) => Boolean(req.headers.authorization) || hasSessionCookie(req);

// Browsers may keep public catalogue answers briefly and show a stale copy
// while fetching a fresh one. Never shared caches for anything signed-in.
const publicHeaders = (res, ttlMs) => {
    const seconds = Math.max(1, Math.round(ttlMs / 1000));
    res.set("Cache-Control", `public, max-age=${Math.min(seconds, 60)}, stale-while-revalidate=${seconds * 2}`);
};

const send = (res, body, ttlMs, label) => {
    publicHeaders(res, ttlMs);
    res.set("X-Cache", label);
    return res.status(200).json(body);
};

const publicCache = ({ ttlMs = DEFAULT_TTL_MS } = {}) => async (req, res, next) => {
    // Signed-in requests may differ per user: never cached.
    if (req.method !== "GET" || isSignedIn(req)) {
        return next();
    }

    const key = req.originalUrl;
    const hit = entries.get(key);

    if (hit && hit.expires > Date.now()) {
        stats.hits += 1;
        return send(res, hit.body, ttlMs, "HIT");
    }
    entries.delete(key);

    // The same page is already being loaded for someone else: wait for it
    // instead of sending a second identical query to the database.
    const pending = loading.get(key);
    if (pending) {
        const body = await Promise.race([
            pending,
            new Promise((resolve) => setTimeout(() => resolve(null), WAIT_FOR_LOAD_MS).unref?.())
        ]).catch(() => null);

        if (body) {
            stats.shared += 1;
            return send(res, body, ttlMs, "HIT-SHARED");
        }
        // The first load failed or was slow: load it ourselves.
        return next();
    }

    stats.misses += 1;

    let settle;
    const promise = new Promise((resolve) => { settle = resolve; });
    loading.set(key, promise);
    const done = (body) => {
        if (loading.get(key) === promise) loading.delete(key);
        settle(body);
    };

    const json = res.json.bind(res);
    res.json = (body) => {
        if (res.statusCode === 200) {
            if (entries.size >= MAX_ENTRIES) {
                entries.delete(entries.keys().next().value);
            }
            entries.set(key, { body, expires: Date.now() + ttlMs });
            publicHeaders(res, ttlMs);
            done(body);
        } else {
            res.set("Cache-Control", "no-store");
            done(null);
        }
        res.set("X-Cache", "MISS");
        return json(body);
    };

    // Errors and aborted requests must not leave waiters hanging.
    res.on("close", () => done(null));

    next();
};

// Writes that cannot change anything the public catalogue shows: a
// visitor's own cart, wishlist, login, profile, addresses, contact form
// STL price checks and checkout price quotes. Every other successful write clears the cache
// (seller changes, orders and cancellations move stock, reviews move
// ratings), so an unknown route errs on the side of fresh data.
const NO_CATALOGUE_EFFECT = [
    /\/auth(\/|$)/,
    /\/cart(\/|$)/,
    /\/wishlist(\/|$)/,
    /\/contact(\/|$)/,
    /\/account\/(profile|addresses)(\/|$)/,
    /\/custom-print\/slice$/,
    /\/checkout\/quote$/
];

const clearCacheOnWrite = (req, res, next) => {
    const readOnly = ["GET", "HEAD", "OPTIONS"].includes(req.method);
    const noEffect = NO_CATALOGUE_EFFECT.some((pattern) => pattern.test(req.path));

    if (!readOnly && !noEffect) {
        res.on("finish", () => {
            if (res.statusCode < 400) clearPublicCache();
        });
    }

    next();
};

module.exports = { publicCache, clearCacheOnWrite, clearPublicCache, cacheStats };
