// ==========================================
// SHORT-LIVED CACHE FOR PUBLIC CATALOGUE READS
// Product, category, material, review and offer lists are the same for
// every visitor, signed in or not, and each database round trip is slow
// (far-away region), so these GET responses are kept in memory (cache-aside).
// Answers made for one customer are never kept. Any successful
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

// Goes up with every clear. An answer that was already loading when the data
// changed may be out of date, so it is not kept or shared.
let generation = 0;

const clearPublicCache = () => {
    entries.clear();
    loading.clear();
    generation += 1;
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

// Routes under the catalogue that answer for one customer.
const PERSONAL = /\/mine\/?$/;

const isSignedIn = (req) => Boolean(req.headers.authorization) || hasSessionCookie(req);

// Browsers may keep public catalogue answers briefly and show a stale copy
// while fetching a fresh one. Signed-in visitors always ask the API, so a
// seller sees their own changes at once.
const publicHeaders = (req, res, ttlMs) => {
    if (isSignedIn(req)) {
        res.set("Cache-Control", "no-store");
        return;
    }
    const seconds = Math.max(1, Math.round(ttlMs / 1000));
    res.set("Cache-Control", `public, max-age=${Math.min(seconds, 60)}, stale-while-revalidate=${seconds * 2}`);
};

// `text` is the finished JSON: turning a product list into text again for
// every visitor was most of the work of a cached answer.
const send = (req, res, text, ttlMs, label) => {
    publicHeaders(req, res, ttlMs);
    res.set("X-Cache", label);
    return res.status(200).type("json").send(text);
};

const publicCache = ({ ttlMs = DEFAULT_TTL_MS } = {}) => async (req, res, next) => {
    if (req.method !== "GET" || PERSONAL.test(req.path)) {
        return next();
    }

    const key = req.originalUrl;
    const hit = entries.get(key);

    if (hit && hit.expires > Date.now()) {
        stats.hits += 1;
        return send(req, res, hit.text, ttlMs, "HIT");
    }
    entries.delete(key);

    // The same page is already being loaded for someone else: wait for it
    // instead of sending a second identical query to the database.
    const pending = loading.get(key);
    if (pending) {
        const text = await Promise.race([
            pending,
            new Promise((resolve) => setTimeout(() => resolve(null), WAIT_FOR_LOAD_MS).unref?.())
        ]).catch(() => null);

        if (text) {
            stats.shared += 1;
            return send(req, res, text, ttlMs, "HIT-SHARED");
        }
        // The first load failed or was slow: load it ourselves.
        return next();
    }

    stats.misses += 1;

    let settle;
    const promise = new Promise((resolve) => { settle = resolve; });
    loading.set(key, promise);
    const startedIn = generation;
    const done = (text) => {
        if (loading.get(key) === promise) loading.delete(key);
        settle(text);
    };

    const json = res.json.bind(res);
    res.json = (body) => {
        // req.user: the route checked who is asking, so the answer is theirs.
        if (res.statusCode === 200 && startedIn === generation && !req.user) {
            const text = JSON.stringify(body);
            if (entries.size >= MAX_ENTRIES) {
                entries.delete(entries.keys().next().value);
            }
            entries.set(key, { text, expires: Date.now() + ttlMs });
            publicHeaders(req, res, ttlMs);
            done(text);
        } else {
            // An error, or an answer from before a change.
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
