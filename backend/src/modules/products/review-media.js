const crypto = require("crypto");
const path = require("path");
const multer = require("multer");

const ApiError = require("../../utils/ApiError");
const { verifyFileSignatures } = require("../../utils/fileSignature");
const { supabaseAdmin } = require("../../database/supabase");

// Photos and videos customers attach to a product review (migration 035).
// Files go to the public "review-media" bucket under
// <user id>/<product id>/<random name>. The API uploads them with the
// service role only after the database confirms the customer received
// the product, so customers need no storage permissions of their own.

const BUCKET = "review-media";
const MAX_IMAGES = 4;
const MAX_VIDEOS = 1;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_VIDEO_BYTES = 25 * 1024 * 1024;

const IMAGE_TYPES = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp"
};

const VIDEO_TYPES = {
    ".mp4": "video/mp4",
    ".webm": "video/webm",
    ".mov": "video/quicktime"
};

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_VIDEO_BYTES, files: MAX_IMAGES + MAX_VIDEOS, fields: 10 },
    fileFilter: (req, file, callback) => {
        const extension = path.extname(file.originalname || "").toLowerCase();
        const allowed = file.fieldname === "video" ? VIDEO_TYPES : IMAGE_TYPES;

        if (!allowed[extension]) {
            return callback(new ApiError(
                400,
                file.fieldname === "video"
                    ? "Videos must be MP4, WebM or MOV files"
                    : "Photos must be JPG, PNG or WebP files"
            ));
        }

        callback(null, true);
    }
});

// Fields "images" (up to 4) and "video" (1). JSON requests pass through.
const parseReviewMedia = (req, res, next) => {
    upload.fields([
        { name: "images", maxCount: MAX_IMAGES },
        { name: "video", maxCount: MAX_VIDEOS }
    ])(req, res, (error) => {
        if (!error) {
            const tooBig = (req.files?.images || []).find((file) => file.size > MAX_IMAGE_BYTES);
            if (tooBig) return next(new ApiError(400, "Each photo must be 5 MB or smaller"));
            return verifyFileSignatures(req, res, next);
        }

        if (error instanceof multer.MulterError) {
            const messages = {
                LIMIT_FILE_SIZE: "The video must be 25 MB or smaller",
                LIMIT_FILE_COUNT: "Attach up to 4 photos and 1 video",
                LIMIT_UNEXPECTED_FILE: "Attach up to 4 photos and 1 video"
            };
            return next(new ApiError(400, messages[error.code] || "Invalid file upload"));
        }

        next(error);
    });
};

const uploadedFiles = (req) => [
    ...(req.files?.images || []).map((file) => ({ file, type: "image" })),
    ...(req.files?.video || []).map((file) => ({ file, type: "video" }))
];

const removeReviewMedia = async (paths) => {
    if (!paths.length) return;

    const { error } = await supabaseAdmin.storage.from(BUCKET).remove(paths);
    if (error) console.error("[REVIEW MEDIA] Could not delete files:", error.message);
};

// Uploads the request's files; returns [{ path, type }]. On any failure the
// files already uploaded are removed again.
const uploadReviewMedia = async (userId, productId, entries) => {
    const saved = [];

    try {
        for (const { file, type } of entries) {
            const extension = path.extname(file.originalname).toLowerCase();
            const contentType = (type === "video" ? VIDEO_TYPES : IMAGE_TYPES)[extension];
            const storagePath = `${userId}/${productId}/${crypto.randomUUID()}${extension}`;

            const { error } = await supabaseAdmin.storage
                .from(BUCKET)
                .upload(storagePath, file.buffer, { contentType, upsert: false });

            if (error) {
                console.error("[REVIEW MEDIA] Upload failed:", error.message);
                throw new ApiError(
                    /bucket not found/i.test(error.message) ? 503 : 500,
                    /bucket not found/i.test(error.message)
                        ? "Photo and video reviews need the latest database update (migration 035)."
                        : "Unable to upload your photos or video. Please try again."
                );
            }

            saved.push({ path: storagePath, type });
        }
    } catch (error) {
        await removeReviewMedia(saved.map((item) => item.path));
        throw error;
    }

    return saved;
};

// Stored [{ path, type }] -> [{ path, type, url }] (getPublicUrl makes no request).
const withMediaUrls = (media) =>
    (Array.isArray(media) ? media : [])
        .filter((item) => item && typeof item.path === "string")
        .map((item) => ({
            ...item,
            url: supabaseAdmin.storage.from(BUCKET).getPublicUrl(item.path).data?.publicUrl || null
        }));

module.exports = {
    BUCKET,
    MAX_IMAGES,
    MAX_VIDEOS,
    parseReviewMedia,
    uploadedFiles,
    uploadReviewMedia,
    removeReviewMedia,
    withMediaUrls
};
