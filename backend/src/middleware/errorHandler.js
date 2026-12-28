const { MulterError } = require("multer");
const env = require("../config/env");

// A rejected upload is the sender's mistake, not a server fault.
const UPLOAD_MESSAGES = {
    LIMIT_FILE_SIZE: "The file is too large",
    LIMIT_FILE_COUNT: "Too many files",
    LIMIT_UNEXPECTED_FILE: "Too many files, or a file in an unexpected field"
};

const errorHandler = (err, req, res, next) => {

    if (res.headersSent) {
        return next(err);
    }

    let statusCode = err.statusCode || 500;
    let message = err.message || "Internal Server Error";

    // Handle invalid JSON
    if (
        err instanceof SyntaxError &&
        err.status === 400 &&
        "body" in err
    ) {
        statusCode = 400;
        message = "Invalid JSON request body";
    }

    if (err instanceof MulterError) {
        statusCode = 400;
        message = UPLOAD_MESSAGES[err.code] || "Invalid file upload";
    }

    // Validate HTTP status code
    if (
        !Number.isInteger(statusCode) ||
        statusCode < 400 ||
        statusCode > 599
    ) {
        statusCode = 500;
    }

    // Hide unexpected internal errors in production. ApiError messages are
    // written for users, so they are kept.
    if (statusCode >= 500 && env.NODE_ENV === "production" && !err.isOperational) {
        message = "Internal Server Error";
    }

    // Server faults are always logged (with the stack) so production problems
    // leave a trace. Expected client errors (bad input, not signed in) get one
    // line, and only outside production.
    if (statusCode >= 500) {
        console.error(`[${req.method} ${req.originalUrl}]`, err);
    } else if (env.NODE_ENV !== "production" && env.NODE_ENV !== "test") {
        console.warn(`[${req.method} ${req.originalUrl}] ${statusCode} ${message}`);
    }

    const response = {
        success: false,
        message,
        statusCode
    };

    if (err.isOperational && err.details) {
        response.details = err.details;
    }

    res.status(statusCode).json(response);
};

module.exports = errorHandler;