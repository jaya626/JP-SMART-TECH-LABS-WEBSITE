
const multer = require("multer");
const ApiError = require("../utils/ApiError");

// ==========================================
// UPLOAD CONFIGURATION
// ==========================================

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB
const MAX_FILES = 5;

const ALLOWED_MIME_TYPES = [
    "image/jpeg",
    "image/png",
    "image/webp"
];

const ALLOWED_EXTENSIONS = [
    ".jpg",
    ".jpeg",
    ".png",
    ".webp"
];

// ==========================================
// MEMORY STORAGE
// ==========================================

const storage = multer.memoryStorage();

// ==========================================
// FILE VALIDATION
// ==========================================

const fileFilter = (req, file, callback) => {
    const extension = file.originalname
        .toLowerCase()
        .slice(file.originalname.lastIndexOf("."));

    if (!ALLOWED_MIME_TYPES.includes(file.mimetype)) {
        return callback(
            new ApiError(400, "Only JPEG, PNG and WebP images are allowed")
        );
    }

    if (!ALLOWED_EXTENSIONS.includes(extension)) {
        return callback(
            new ApiError(400, "Invalid image file extension")
        );
    }

    callback(null, true);
};

// ==========================================
// MULTER INSTANCE
// ==========================================

const upload = multer({
    storage,
    fileFilter,
    limits: {
        fileSize: MAX_FILE_SIZE,
        files: MAX_FILES,
        fields: 10,
        parts: 15
    }
});

// ==========================================
// EXPORTS
// ==========================================

module.exports = {
    upload,
    MAX_FILE_SIZE,
    MAX_FILES,
    ALLOWED_MIME_TYPES
};
