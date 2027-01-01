const path = require("path");
const multer = require("multer");
const ApiError = require("../../utils/ApiError");
const { verifyFileSignatures } = require("../../utils/fileSignature");

// 3D model and reference files for custom print requests. The storage
// bucket allows up to 20 MB per file.
const MAX_FILE_SIZE = 20 * 1024 * 1024;

// The customise page can send several models in one request ("files").
const MAX_FILES = 10;

const ALLOWED_EXTENSIONS = [
    ".stl", ".obj", ".3mf", ".step", ".stp", ".gcode", ".zip",
    ".pdf", ".jpg", ".jpeg", ".png", ".webp",
    // Reference videos
    ".mp4", ".mov", ".webm"
];

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_FILE_SIZE, files: MAX_FILES + 1, fields: 30, fieldSize: 64 * 1024 },
    // 3D files arrive with many different MIME types, so the extension decides.
    fileFilter: (req, file, callback) => {
        const extension = path.extname(file.originalname || "").toLowerCase();

        if (!ALLOWED_EXTENSIONS.includes(extension)) {
            return callback(new ApiError(
                400,
                "Upload an STL, OBJ, 3MF, STEP, G-code, ZIP, PDF, image or video file"
            ));
        }

        callback(null, true);
    }
});

// One optional file in "file", or up to 10 in "files"; multer errors become 400s.
// "picture" is the customise page's own JPG of the models, for the bill.
// Afterwards req.uploadedFiles lists every file in the order sent.
const uploadRequestFile = (req, res, next) => {
    upload.fields([{ name: "file", maxCount: 1 }, { name: "files", maxCount: MAX_FILES }, { name: "picture", maxCount: 1 }])(req, res, (error) => {
        if (!error) {
            req.uploadedFiles = [...(req.files?.file || []), ...(req.files?.files || [])].slice(0, MAX_FILES);
            req.modelPicture = req.files?.picture?.[0] || null;
            // The file's contents must match its type (not just its name).
            return verifyFileSignatures(req, res, next);
        }

        if (error instanceof multer.MulterError) {
            return next(new ApiError(
                400,
                error.code === "LIMIT_FILE_SIZE"
                    ? "Each file must be 20 MB or smaller"
                    : error.code === "LIMIT_FILE_COUNT" || error.code === "LIMIT_UNEXPECTED_FILE"
                        ? `Send up to ${MAX_FILES} files`
                        : "Invalid file upload"
            ));
        }

        next(error);
    });
};

module.exports = { uploadRequestFile, ALLOWED_EXTENSIONS, MAX_FILE_SIZE, MAX_FILES };
