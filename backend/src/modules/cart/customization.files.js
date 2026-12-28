const crypto = require("crypto");
const path = require("path");
const multer = require("multer");

const ApiError = require("../../utils/ApiError");
const { verifyFileSignatures } = require("../../utils/fileSignature");
const { supabaseAdmin } = require("../../database/supabase");
const { MAX_FIELDS, customizationItems } = require("../products/product-customization");

// Photos and videos customers send for personalised products. They live in
// the private "customization-files" bucket (migration 041) under
// <user id>/<random name>; people see them through short-lived links only.

const BUCKET = "customization-files";
const LINK_SECONDS = 60 * 60;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_VIDEO_BYTES = 25 * 1024 * 1024;

const FILE_TYPES = {
    image: { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" },
    video: { ".mp4": "video/mp4", ".webm": "video/webm", ".mov": "video/quicktime" }
};

const extensionOf = (name) => path.extname(name || "").toLowerCase();

const upload = multer({
    storage: multer.memoryStorage(),
    // Keeps file names in Tamil, Hindi etc. readable.
    defParamCharset: "utf8",
    limits: { fileSize: MAX_VIDEO_BYTES, files: MAX_FIELDS, fields: 10, fieldSize: 16 * 1024 },
    fileFilter: (req, file, callback) => {
        const extension = extensionOf(file.originalname);

        if (!FILE_TYPES.image[extension] && !FILE_TYPES.video[extension]) {
            return callback(new ApiError(400, "Upload a JPG, PNG or WebP photo, or an MP4, WebM or MOV video"));
        }

        callback(null, true);
    }
});

// One file per requested detail, named after the detail's id.
const parseCustomizationUpload = (req, res, next) => {
    upload.any()(req, res, (error) => {
        if (!error) return verifyFileSignatures(req, res, next);

        if (error instanceof multer.MulterError) {
            const messages = {
                LIMIT_FILE_SIZE: "Photos can be up to 10 MB and videos up to 25 MB",
                LIMIT_FILE_COUNT: `Upload up to ${MAX_FIELDS} files`
            };
            return next(new ApiError(400, messages[error.code] || "Invalid file upload"));
        }

        next(error);
    });
};

// Throws unless the file suits the requested type ("image" or "video").
const checkFile = (file, field) => {
    if (!FILE_TYPES[field.type][extensionOf(file.originalname)]) {
        throw new ApiError(400, field.type === "image"
            ? `"${field.label}" must be a JPG, PNG or WebP photo`
            : `"${field.label}" must be an MP4, WebM or MOV video`);
    }

    if (field.type === "image" && file.size > MAX_IMAGE_BYTES) {
        throw new ApiError(400, `"${field.label}" must be 10 MB or smaller`);
    }
};

const removeFiles = async (paths) => {
    if (paths.length === 0) return;

    const { error } = await supabaseAdmin.storage.from(BUCKET).remove(paths);
    if (error) console.error("[CUSTOMIZATION] Could not delete files:", error.message);
};

// Stores one checked file; returns its details for the cart line.
const storeFile = async (userId, file, type) => {
    const extension = extensionOf(file.originalname);
    const storagePath = `${userId}/${crypto.randomUUID()}${extension}`;

    const { error } = await supabaseAdmin.storage
        .from(BUCKET)
        .upload(storagePath, file.buffer, { contentType: FILE_TYPES[type][extension], upsert: false });

    if (error) {
        console.error("[CUSTOMIZATION] Upload failed:", error.message);
        throw new ApiError(500, "Unable to upload your file. Please try again.");
    }

    return { path: storagePath, name: path.basename(file.originalname).slice(-120), size: file.size };
};

// Only a customer's own uploads. Links are signed with the service role, so
// a cart line edited to point at someone else's file must not get one.
const isOwnPath = (userId, storagePath) =>
    typeof storagePath === "string" &&
    Boolean(userId) &&
    storagePath.startsWith(`${userId}/`) &&
    /^[0-9a-f-]{36}\.[a-z0-9]{2,5}$/.test(storagePath.slice(userId.length + 1));

const ownPaths = (userId, customization) =>
    customizationItems(customization)
        .map((item) => item?.path)
        .filter((storagePath) => isOwnPath(userId, storagePath));

// path -> viewing link. Missing links are left out, never an error.
const signFiles = async (paths) => {
    if (paths.length === 0) return {};

    const { data, error } = await supabaseAdmin.storage.from(BUCKET).createSignedUrls(paths, LINK_SECONDS);

    if (error) {
        console.error("[CUSTOMIZATION] Could not create links:", error.message);
        return {};
    }

    return Object.fromEntries(
        (data || []).filter((item) => item.signedUrl).map((item) => [item.path, item.signedUrl])
    );
};

// A link that saves the file under its original name.
const signDownload = async (storagePath, name) => {
    const { data, error } = await supabaseAdmin.storage
        .from(BUCKET)
        .createSignedUrl(storagePath, LINK_SECONDS, { download: name || true });

    if (error) console.error("[CUSTOMIZATION] Could not create a download link:", error.message);

    return data?.signedUrl || null;
};

// Deletes the files of removed cart lines, except those an order uses (an
// online order keeps its cart until it is paid). `supabase` is the
// customer's client, so only their own orders are checked.
const releaseFiles = async (supabase, userId, lines) => {
    try {
        const unused = [];

        for (const storagePath of (lines || []).flatMap((line) => ownPaths(userId, line?.customization))) {
            const { data, error } = await supabase
                .from("order_items")
                .select("id")
                .contains("customization", { items: [{ path: storagePath }] })
                .limit(1);

            if (!error && data?.length === 0) unused.push(storagePath);
        }

        await removeFiles(unused);
    } catch (error) {
        // The cart change itself has worked: never fail it over a clean-up.
        console.error("[CUSTOMIZATION] Clean-up failed:", error.message);
    }
};

module.exports = {
    parseCustomizationUpload,
    checkFile,
    storeFile,
    removeFiles,
    releaseFiles,
    ownPaths,
    isOwnPath,
    signFiles,
    signDownload
};
