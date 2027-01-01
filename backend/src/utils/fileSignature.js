const path = require("path");
const ApiError = require("./ApiError");

// Checks that an uploaded file's bytes match its extension, so a renamed
// script or executable cannot be stored as an "image" or "STL". The
// extension and MIME type sent by the browser can be faked; the first
// bytes of the file cannot (without breaking the file).

const startsWith = (buffer, bytes, offset = 0) =>
    buffer.length >= offset + bytes.length && bytes.every((byte, index) => buffer[offset + index] === byte);

const ascii = (buffer, start, end) => buffer.subarray(start, end).toString("latin1");

// True when the start of the file looks like text (no NUL bytes).
const looksLikeText = (buffer) => {
    const sample = buffer.subarray(0, 2048);
    return sample.length > 0 && !sample.includes(0);
};

const isStl = (buffer) => {
    if (buffer.length < 15) return false;
    // ASCII STL
    if (ascii(buffer, 0, 5).toLowerCase() === "solid" && looksLikeText(buffer)) return true;
    // Binary STL: 80-byte header, triangle count, 50 bytes per triangle
    if (buffer.length < 84) return false;
    const triangles = buffer.readUInt32LE(80);
    return triangles > 0 && buffer.length === 84 + triangles * 50;
};

const CHECKS = {
    ".jpg": (b) => startsWith(b, [0xff, 0xd8, 0xff]),
    ".jpeg": (b) => startsWith(b, [0xff, 0xd8, 0xff]),
    ".png": (b) => startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    ".webp": (b) => ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 12) === "WEBP",
    ".pdf": (b) => ascii(b, 0, 5) === "%PDF-",
    ".zip": (b) => startsWith(b, [0x50, 0x4b, 0x03, 0x04]),
    ".3mf": (b) => startsWith(b, [0x50, 0x4b, 0x03, 0x04]),
    ".stl": isStl,
    ".obj": looksLikeText,
    ".gcode": looksLikeText,
    ".step": (b) => ascii(b, 0, 64).includes("ISO-10303-21"),
    ".stp": (b) => ascii(b, 0, 64).includes("ISO-10303-21"),
    ".mp4": (b) => ascii(b, 4, 8) === "ftyp",
    ".mov": (b) => ascii(b, 4, 8) === "ftyp" || ["moov", "mdat", "wide", "free"].includes(ascii(b, 4, 8)),
    ".webm": (b) => startsWith(b, [0x1a, 0x45, 0xdf, 0xa3])
};

const matchesSignature = (file) => {
    const extension = path.extname(file?.originalname || "").toLowerCase();
    const check = CHECKS[extension];
    return Boolean(check && file?.buffer && check(file.buffer));
};

// Express middleware: rejects the request when any uploaded file's
// contents do not match its file type. Works with single, array and
// fields uploads (req.file / req.files).
const verifyFileSignatures = (req, res, next) => {
    const files = [];
    if (req.file) files.push(req.file);
    if (Array.isArray(req.files)) files.push(...req.files);
    else if (req.files && typeof req.files === "object") {
        Object.values(req.files).forEach((list) => files.push(...list));
    }

    const bad = files.find((file) => !matchesSignature(file));
    if (bad) {
        return next(new ApiError(400, `"${bad.originalname}" is not a valid ${path.extname(bad.originalname).slice(1).toUpperCase() || "supported"} file`));
    }

    next();
};

module.exports = { matchesSignature, verifyFileSignatures, isStl };
