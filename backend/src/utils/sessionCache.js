// ==========================================
// RECENTLY CHECKED SIGN-INS
// One page view sends several signed-in requests, and each one used to ask
// Supabase twice who the visitor is. The answer is now kept for a short
// time, so 10,000 shoppers do not mean 20,000 extra questions per page.
//
// Kept safe by these rules:
// - Only page views of customers (GET) use it. Every change, payment and
//   seller or admin request is checked with Supabase each time.
// - An entry never outlives the access token itself.
// - Signing out or changing the password removes the entry straight away.
// - Tokens are not stored, only their fingerprint (SHA-256).
//
// Kept in this process. If the API runs as several copies, a sign-out made
// on one copy reaches page views on the others within TTL_MS.
// ==========================================

const crypto = require("crypto");

const TTL_MS = 2 * 60 * 1000;
const MAX_ENTRIES = 20000;

const users = new Map(); // token fingerprint -> { value: { id, email }, expires }
const profiles = new Map(); // user id -> { value: { role, is_active }, expires }
const loadingUsers = new Map();
const loadingProfiles = new Map();

// Goes up with every removal, so an answer that was already on its way
// when the customer signed out is not kept.
let generation = 0;

const fingerprint = (token) => crypto.createHash("sha256").update(token).digest("base64url");

// When the token runs out, in milliseconds. 0 when it cannot be read: such
// an answer is not kept. (Supabase has checked the token, this only reads it.)
const tokenExpiry = (token) => {
    try {
        const { exp } = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));
        return Number.isFinite(exp) ? exp * 1000 : 0;
    } catch {
        return 0;
    }
};

const read = (store, key) => {
    const entry = store.get(key);
    if (!entry) return null;
    if (entry.expires > Date.now()) return entry.value;
    store.delete(key);
    return null;
};

const keep = (store, key, value, expires) => {
    if (expires <= Date.now()) return;
    if (store.size >= MAX_ENTRIES) store.delete(store.keys().next().value);
    store.set(key, { value, expires });
};

// Requests arriving together share one question. load() returns
// { value, expires }, or throws; failures are never kept.
const remember = async (store, loading, key, load) => {
    const known = read(store, key);
    if (known) return known;

    const pending = loading.get(key);
    if (pending) return pending;

    const startedIn = generation;
    const promise = (async () => {
        const { value, expires } = await load();
        if (startedIn === generation) keep(store, key, value, expires);
        return value;
    })();

    loading.set(key, promise);
    try {
        return await promise;
    } finally {
        if (loading.get(key) === promise) loading.delete(key);
    }
};

const rememberUser = (token, load) =>
    remember(users, loadingUsers, fingerprint(token), async () => ({
        value: await load(),
        expires: Math.min(Date.now() + TTL_MS, tokenExpiry(token))
    }));

// Only active customers are kept, so staff rights are never out of date.
const rememberProfile = (userId, load) =>
    remember(profiles, loadingProfiles, userId, async () => {
        const value = await load();
        const keepIt = value?.role === "customer" && value.is_active === true;
        return { value, expires: keepIt ? Date.now() + TTL_MS : 0 };
    });

const forgetUser = (userId) => {
    generation += 1;
    loadingUsers.clear();
    loadingProfiles.clear();
    profiles.delete(userId);
    for (const [key, entry] of users) {
        if (entry.value.id === userId) users.delete(key);
    }
};

const forgetToken = (token) => {
    generation += 1;
    loadingUsers.clear();
    users.delete(fingerprint(token));
};

const clearSessionCache = () => {
    generation += 1;
    for (const store of [users, profiles, loadingUsers, loadingProfiles]) store.clear();
};

module.exports = { rememberUser, rememberProfile, forgetUser, forgetToken, clearSessionCache, TTL_MS };
