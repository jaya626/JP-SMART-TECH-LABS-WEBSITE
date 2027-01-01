const crypto = require("crypto");

const env = require("../../config/env");
const slicer = require("./bambuSlicer");

// ==========================================
// SLICE JOBS
// Slicing takes from seconds to minutes, so the page starts a job and
// asks for its result. Jobs run SLICER_CONCURRENCY at a time; the same
// file with the same settings is answered from a cache.
// Everything is in memory: a restart only loses jobs in progress.
// ==========================================

const MAX_WAITING = 30;
// Waiting files are held in memory: 30 of 20 MB would exhaust the server.
const MAX_WAITING_BYTES = 100 * 1024 * 1024;
const JOB_TTL_MS = 30 * 60 * 1000;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const CACHE_LIMIT = 500;

const jobs = new Map();
const cache = new Map();
const waiting = [];
let running = 0;

const cacheKey = (buffer, settings) => {
    const hash = crypto.createHash("sha256").update(buffer).digest("hex");
    return [hash, settings.material, settings.nozzle, settings.layerHeight, settings.infill].join("|");
};

const prune = () => {
    const now = Date.now();
    for (const [id, job] of jobs) {
        if (now - job.updatedAt > JOB_TTL_MS && job.status !== "queued" && job.status !== "running") jobs.delete(id);
    }
    for (const [key, entry] of cache) {
        if (entry.expires < now) cache.delete(key);
    }
};

const waitingBytes = () =>
    waiting.reduce((total, id) => total + (jobs.get(id)?.buffer?.length || 0), 0);

const publicJob = (job) => ({
    id: job.id,
    status: job.status,
    position: job.status === "queued" ? waiting.indexOf(job.id) + 1 : 0,
    result: job.result || null,
    error: job.error || null
});

const pump = () => {
    while (running < env.SLICER_CONCURRENCY && waiting.length > 0) {
        const job = jobs.get(waiting.shift());
        if (!job) continue;

        running += 1;
        job.status = "running";
        job.updatedAt = Date.now();

        slicer.slice(job.buffer, job.settings)
            .then((result) => {
                job.status = "done";
                job.result = result;
                if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value);
                cache.set(job.key, { result, expires: Date.now() + CACHE_TTL_MS });
            })
            .catch((error) => {
                job.status = "failed";
                job.error = error instanceof slicer.SlicerError
                    ? error.message
                    : "Bambu Studio couldn't slice this file. We'll price it by hand in the quote.";
                console.error("[SLICER] Slice failed:", error.detail || error.message);
            })
            .finally(() => {
                job.buffer = null;
                job.updatedAt = Date.now();
                running -= 1;
                pump();
            });
    }
};

/**
 * Starts (or answers from cache) a slice. Returns the job as the page sees it.
 * Throws { status: 503 } when the queue is full.
 */
const startJob = (buffer, settings) => {
    prune();

    const key = cacheKey(buffer, settings);
    const id = crypto.randomUUID();
    const cached = cache.get(key);

    if (cached && cached.expires > Date.now()) {
        const job = { id, key, status: "done", result: cached.result, updatedAt: Date.now() };
        jobs.set(id, job);
        return publicJob(job);
    }

    if (waiting.length >= MAX_WAITING || waitingBytes() + buffer.length > MAX_WAITING_BYTES) {
        const error = new Error("The slicer is busy. Please try again in a minute.");
        error.status = 503;
        throw error;
    }

    const job = { id, key, status: "queued", buffer, settings, updatedAt: Date.now() };
    jobs.set(id, job);
    waiting.push(id);
    pump();
    return publicJob(job);
};

const getJob = (id) => {
    const job = jobs.get(id);
    return job ? publicJob(job) : null;
};

module.exports = { startJob, getJob };
