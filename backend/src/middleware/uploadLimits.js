// ==========================================
// LIMITS FOR LARGE UPLOADS
// Uploaded files are held in memory until they reach storage, so a few big
// ones at the same time could exhaust the server. One request may send
// MAX_REQUEST_BYTES, and only MAX_AT_ONCE large requests are read at a
// time; the others wait (their data stays with the sender meanwhile).
// ==========================================

const ApiError = require("../utils/ApiError");

const MB = 1024 * 1024;
const MAX_REQUEST_BYTES = 60 * MB;
// Smaller uploads never wait.
const LARGE_BYTES = 5 * MB;
const MAX_AT_ONCE = 2;
const MAX_WAITING = 20;
const MAX_WAIT_MS = 60 * 1000;

let active = 0;
const waiting = [];

const release = () => {
    active -= 1;
    waiting.shift()?.();
};

const limitUpload = (req, res, next) => {
    // Unknown length (chunked): treated as large.
    const length = Number(req.headers["content-length"] ?? LARGE_BYTES);

    if (length > MAX_REQUEST_BYTES) {
        return next(new ApiError(413, `Send up to ${MAX_REQUEST_BYTES / MB} MB in total. Remove a file or send them separately.`));
    }
    if (length < LARGE_BYTES) return next();

    let timer;
    const start = () => {
        clearTimeout(timer);
        active += 1;
        // The memory is free once the answer is sent or the sender leaves.
        res.once("close", release);
        next();
    };

    if (active < MAX_AT_ONCE) return start();

    const leave = () => {
        clearTimeout(timer);
        const index = waiting.indexOf(turn);
        if (index >= 0) waiting.splice(index, 1);
    };
    const turn = () => {
        res.off("close", leave);
        start();
    };
    const busy = () => next(new ApiError(503, "Many files are being uploaded right now. Please try again in a minute."));

    if (waiting.length >= MAX_WAITING) return busy();

    waiting.push(turn);
    res.once("close", leave);
    timer = setTimeout(() => {
        res.off("close", leave);
        leave();
        busy();
    }, MAX_WAIT_MS);
};

module.exports = { limitUpload, MAX_REQUEST_BYTES, MAX_AT_ONCE };
