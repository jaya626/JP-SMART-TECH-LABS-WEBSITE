const path = require("path");
const multer = require("multer");
const ApiError = require("../../utils/ApiError");
const { verifyFileSignatures } = require("../../utils/fileSignature");

// 3D model and reference files for custom print requests. The storage
// bucket allows up to 20 MB per file.
const MAX_FILE_SIZE = 20 * 1024 * 1024;

const ALLOWED_EXTENSIONS = [
    ".stl", ".obj", ".3mf", ".step", ".stp", ".zip",
    ".pdf", ".jpg", ".jpeg", ".png", ".webp"
];

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_FILE_SIZE, files: 1, fields: 20 },
    // 3D files arrive with many different MIME types, so the extension decides.
    fileFilter: (req, file, callback) => {
        const extension = path.extname(file.originalname || "").toLowerCase();

        if (!ALLOWED_EXTENSIONS.includes(extension)) {
            return callback(new ApiError(
                400,
                "Upload an STL, OBJ, 3MF, STEP, ZIP, PDF or image file"
            ));
        }

        callback(null, true);
    }
});

// One optional file in the "file" field; multer errors become 400s.
const uploadRequestFile = (req, res, next) => {
    upload.single("file")(req, res, (error) => {
        // The file's contents must match its type (not just its name).
        if (!error) return verifyFileSignatures(req, res, next);

        if (error instanceof multer.MulterError) {
            return next(new ApiError(
                400,
                error.code === "LIMIT_FILE_SIZE"
                    ? "The file is larger than 20 MB"
                    : "Invalid file upload"
            ));
        }

        next(error);
    });
};

module.exports = { uploadRequestFile, ALLOWED_EXTENSIONS, MAX_FILE_SIZE };
