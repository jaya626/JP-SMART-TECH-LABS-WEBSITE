const env = require("../config/env");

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

    // Validate HTTP status code
    if (
        !Number.isInteger(statusCode) ||
        statusCode < 400 ||
        statusCode > 599
    ) {
        statusCode = 500;
    }

    // Hide internal errors in production
    if (statusCode >= 500 && env.NODE_ENV === "production") {
        message = "Internal Server Error";
    }

    if (env.NODE_ENV !== "production") {
        console.error(err);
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