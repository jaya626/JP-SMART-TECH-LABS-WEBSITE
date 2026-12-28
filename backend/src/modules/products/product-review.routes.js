const express = require("express");
const rateLimit = require("express-rate-limit");
const { body, param, query } = require("express-validator");

const authenticate = require("../../middleware/authenticate");
const authorize = require("../../middleware/authorize");
const validateRequest = require("../../middleware/validateRequest");
const { createSupabaseAuthClient } = require("../../database/supabase");
const rpcError = require("../../utils/rpcError");
const ApiError = require("../../utils/ApiError");
const {
    parseReviewMedia,
    uploadedFiles,
    uploadReviewMedia,
    removeReviewMedia,
    withMediaUrls
} = require("./review-media");
const { limitUpload } = require("../../middleware/uploadLimits");

// Product reviews (migration 035). Writes go through database functions
// that only accept customers who received the product. Reviews can carry
// up to 4 photos and 1 video (see review-media.js).

const router = express.Router();
const MIGRATION = "035";

const productIdRule = param("id").isUUID().withMessage("Invalid product ID");

const reviewLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: "Too many reviews sent. Please try again later." }
});

const respond = (res, status, message, data) =>
    res.status(status).json({ success: true, message, data });

const withUrls = (review) => (review ? { ...review, media: withMediaUrls(review.media) } : review);

// keepMedia: JSON list of already-attached paths to keep when editing.
const parseKeepList = (value) => {
    if (value === undefined || value === null || value === "") return null;

    try {
        const list = typeof value === "string" ? JSON.parse(value) : value;
        if (Array.isArray(list) && list.every((item) => typeof item === "string")) return list;
    } catch {
        // falls through to the error below
    }

    throw new ApiError(400, "Invalid list of photos to keep");
};

// GET /api/v1/products/:id/reviews: published reviews with a rating summary
router.get(
    "/:id/reviews",
    productIdRule,
    query("limit").optional().isInt({ min: 1, max: 50 }).withMessage("Limit must be 1 to 50").toInt(),
    query("offset").optional().isInt({ min: 0, max: 10000 }).withMessage("Invalid offset").toInt(),
    validateRequest,
    async (req, res, next) => {
        try {
            const { data, error } = await createSupabaseAuthClient().rpc("product_reviews_public", {
                p_product_id: req.params.id,
                p_limit: req.query.limit || 20,
                p_offset: req.query.offset || 0
            });

            if (error) throw rpcError(error, "Unable to load reviews", MIGRATION);

            respond(res, 200, "Reviews loaded", {
                ...data,
                reviews: (data?.reviews || []).map(withUrls)
            });
        } catch (error) {
            next(error);
        }
    }
);

// GET /api/v1/products/:id/reviews/mine: can I review, and my review
router.get(
    "/:id/reviews/mine",
    authenticate,
    authorize("customer"),
    productIdRule,
    validateRequest,
    async (req, res, next) => {
        try {
            const { data, error } = await req.supabase.rpc("my_product_review", {
                p_product_id: req.params.id
            });

            if (error) throw rpcError(error, "Unable to load your review", MIGRATION);

            respond(res, 200, "Review status loaded", { ...data, review: withUrls(data?.review) });
        } catch (error) {
            next(error);
        }
    }
);

// POST /api/v1/products/:id/reviews: submit or edit my review.
// JSON, or multipart/form-data with "images" (up to 4) and "video" (1).
router.post(
    "/:id/reviews",
    reviewLimiter,
    authenticate,
    authorize("customer"),
    limitUpload,
    parseReviewMedia,
    productIdRule,
    body("rating").isInt({ min: 1, max: 5 }).withMessage("Choose a rating from 1 to 5 stars").toInt(),
    body("title")
        .optional({ values: "falsy" })
        .isString().withMessage("Title must be text")
        .bail()
        .trim()
        .isLength({ max: 150 }).withMessage("Title must be at most 150 characters"),
    body("review")
        .isString().withMessage("Please write your review")
        .bail()
        .trim()
        .isLength({ min: 10, max: 2000 }).withMessage("Review must contain 10 to 2000 characters"),
    validateRequest,
    async (req, res, next) => {
        let uploaded = [];

        try {
            const productId = req.params.id;
            const keepList = parseKeepList(req.body.keepMedia);
            const files = uploadedFiles(req);

            // Check first, so files are never stored for someone who can't review.
            const { data: status, error: statusError } = await req.supabase.rpc("my_product_review", {
                p_product_id: productId
            });

            if (statusError) throw rpcError(statusError, "Unable to save your review", MIGRATION);

            if (!status?.can_review) {
                throw new ApiError(400, "You can review a product after it has been delivered to you.");
            }

            const existing = Array.isArray(status.review?.media) ? status.review.media : [];
            let media = null; // null keeps the current photos and video

            if (files.length > 0 || keepList !== null) {
                const kept = keepList === null
                    ? existing
                    : existing.filter((item) => keepList.includes(item.path));

                const keptVideos = kept.filter((item) => item.type === "video").length;
                const keptImages = kept.length - keptVideos;
                const newVideos = files.filter((entry) => entry.type === "video").length;

                if (keptImages + files.length - newVideos > 4 || keptVideos + newVideos > 1) {
                    throw new ApiError(400, "Attach up to 4 photos and 1 video.");
                }

                uploaded = await uploadReviewMedia(req.user.id, productId, files);
                media = [...kept, ...uploaded];
            }

            const { data, error } = await req.supabase.rpc("submit_product_review", {
                p_product_id: productId,
                p_rating: req.body.rating,
                p_title: req.body.title || null,
                p_review: req.body.review,
                p_media: media
            });

            if (error) throw rpcError(error, "Unable to save your review", MIGRATION);

            // Delete files the customer removed from the review.
            if (media !== null) {
                const keptPaths = new Set(media.map((item) => item.path));
                await removeReviewMedia(existing.map((item) => item.path).filter((p) => !keptPaths.has(p)));
            }

            respond(res, 201, "Thanks! Your review will appear once it's approved.", withUrls(data));
        } catch (error) {
            await removeReviewMedia(uploaded.map((item) => item.path));
            next(error);
        }
    }
);

module.exports = router;
