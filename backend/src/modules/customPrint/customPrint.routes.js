const express = require("express");
const multer = require("multer");
const rateLimit = require("express-rate-limit");

const { supabaseAdmin } = require("../../database/supabase");
const ApiError = require("../../utils/ApiError");
const { verifyFileSignatures } = require("../../utils/fileSignature");
const { limitUpload } = require("../../middleware/uploadLimits");
const { publicCache } = require("../../middleware/publicCache");
const pricing = require("./customPrint.pricing");
const slicer = require("./bambuSlicer");
const queue = require("./sliceQueue");

// ==========================================
// CUSTOMISE PAGE (public)
//   GET  /custom-print/pricing      seller's rates and visible price lines
//   GET  /custom-print/slicer       whether Bambu Studio slicing is on
//   POST /custom-print/slice        start slicing one STL (multipart "file")
//   GET  /custom-print/slice/:id    the slice job's status and result
// ==========================================

const router = express.Router();

const MAX_STL_BYTES = 20 * 1024 * 1024;
const LAYER_HEIGHTS = [0.08, 0.12, 0.16, 0.2, 0.24, 0.28];
const NOZZLES = ["0.2", "0.4", "0.6", "0.8"];

const sliceLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: "Too many files sliced. Please try again in a few minutes." }
});

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_STL_BYTES, files: 1, fields: 10 },
    fileFilter: (req, file, callback) => {
        if (!/\.stl$/i.test(file.originalname || "")) return callback(new ApiError(400, "Upload an STL file"));
        callback(null, true);
    }
});

const uploadStl = (req, res, next) => {
    upload.single("file")(req, res, (error) => {
        if (!error) return verifyFileSignatures(req, res, next);
        if (error instanceof multer.MulterError) {
            return next(new ApiError(400, error.code === "LIMIT_FILE_SIZE" ? "The file is larger than 20 MB" : "Invalid file upload"));
        }
        next(error);
    });
};

const readSettings = (body) => {
    const material = String(body.material || "");
    const nozzle = String(Number(body.nozzle || 0.4));
    const layerHeight = Number(body.layerHeight);
    const infill = Number(body.infill);

    if (!pricing.MATERIAL_NAMES.includes(material) || material === "Resin") {
        throw new ApiError(400, "Choose a filament material to slice");
    }
    if (!NOZZLES.includes(nozzle)) throw new ApiError(400, "Nozzle must be 0.2, 0.4, 0.6 or 0.8 mm");
    if (!LAYER_HEIGHTS.includes(layerHeight)) throw new ApiError(400, "Layer height is not supported");
    if (!Number.isInteger(infill) || infill < 0 || infill > 100) throw new ApiError(400, "Infill must be 0 to 100%");

    return { material, nozzle, layerHeight, infill };
};

// Kept in memory for a minute; saving new rates clears it.
router.get("/pricing", publicCache({ ttlMs: 60 * 1000 }), async (req, res, next) => {
    try {
        const { data, error } = await supabaseAdmin
            .from("store_settings")
            .select("value")
            .eq("key", pricing.SETTING_KEY)
            .maybeSingle();

        if (error) console.error("[CUSTOM PRINT] Pricing not loaded:", error.code, error.message);

        res.set("Cache-Control", "public, max-age=60");
        res.status(200).json({ success: true, message: "Pricing loaded", data: pricing.normalize(data?.value) });
    } catch (error) {
        next(error);
    }
});

router.get("/slicer", (req, res) => {
    res.status(200).json({ success: true, message: "Slicer status", data: slicer.capabilities() });
});

// Checked before the upload is read: no memory is spent on a file that cannot
// be sliced.
const requireSlicer = (req, res, next) =>
    next(slicer.isAvailable() ? undefined : new ApiError(503, "Bambu Studio slicing isn't set up on the server"));

router.post("/slice", sliceLimiter, requireSlicer, limitUpload, uploadStl, (req, res, next) => {
    try {
        if (!req.file) throw new ApiError(400, "Upload an STL file");

        const job = queue.startJob(req.file.buffer, readSettings(req.body));
        res.status(202).json({ success: true, message: "Slicing started", data: job });
    } catch (error) {
        if (error.status === 503 && !(error instanceof ApiError)) return next(new ApiError(503, error.message));
        next(error);
    }
});

router.get("/slice/:jobId", (req, res, next) => {
    if (!/^[0-9a-f-]{36}$/i.test(req.params.jobId)) return next(new ApiError(400, "Invalid slice job"));

    const job = queue.getJob(req.params.jobId);
    if (!job) return next(new ApiError(404, "This slice job has expired. Please upload the file again."));

    res.set("Cache-Control", "no-store");
    res.status(200).json({ success: true, message: "Slice status", data: job });
});

module.exports = router;
