const express = require("express");
const rateLimit = require("express-rate-limit");
const { body, param } = require("express-validator");

const authenticate = require("../../middleware/authenticate");
const authorize = require("../../middleware/authorize");
const validateRequest = require("../../middleware/validateRequest");
const { supabaseAdmin } = require("../../database/supabase");

const service = require("./serviceRequest.service");
const { getCustomerRequestInvoice } = require("../../services/invoice.service");
const { createServiceRequestValidator } = require("./serviceRequest.validators");
const { uploadRequestFile } = require("./serviceRequest.upload");
const { limitUpload } = require("../../middleware/uploadLimits");

const router = express.Router();

// Custom print requests with file uploads: a few per hour is plenty.
const submitLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 15,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: "Too many requests sent. Please try again later." }
});

router.use(authenticate, authorize("customer"));

// GET /api/v1/service-requests: the customer's own requests
router.get("/", async (req, res, next) => {
    try {
        const data = await service.listMyServiceRequests(req.supabase, req.user.id);
        res.status(200).json({ success: true, message: "Requests loaded", data });
    } catch (error) {
        next(error);
    }
});

// GET /api/v1/service-requests/:requestId/invoice: bill of an approved request
router.get(
    "/:requestId/invoice",
    param("requestId").isUUID().withMessage("Invalid request"),
    validateRequest,
    async (req, res, next) => {
        try {
            const data = await getCustomerRequestInvoice(req.supabase, req.user.id, req.params.requestId);
            res.status(200).json({ success: true, message: "Bill ready", data });
        } catch (error) {
            next(error);
        }
    }
);

// GET /api/v1/service-requests/:requestId/quotation: once the price is sent
router.get(
    "/:requestId/quotation",
    param("requestId").isUUID().withMessage("Invalid request"),
    validateRequest,
    async (req, res, next) => {
        try {
            const data = await getCustomerRequestInvoice(req.supabase, req.user.id, req.params.requestId, { quotation: true });
            res.status(200).json({ success: true, message: "Quotation ready", data });
        } catch (error) {
            next(error);
        }
    }
);

const answerLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: "Too many tries. Please try again later." }
});

// POST /api/v1/service-requests/:requestId/accept: the quotation goes into the cart
router.post(
    "/:requestId/accept",
    answerLimiter,
    param("requestId").isUUID().withMessage("Invalid request"),
    validateRequest,
    async (req, res, next) => {
        try {
            const data = await service.respondToQuotation(req.supabase, req.params.requestId, { accept: true });
            res.status(200).json({ success: true, message: "Added to your cart", data });
        } catch (error) {
            next(error);
        }
    }
);

// POST /api/v1/service-requests/:requestId/changes: { message }
router.post(
    "/:requestId/changes",
    answerLimiter,
    param("requestId").isUUID().withMessage("Invalid request"),
    body("message").isString().trim().isLength({ min: 1, max: 1000 }).withMessage("Tell us what to change (up to 1000 characters)"),
    validateRequest,
    async (req, res, next) => {
        try {
            const data = await service.respondToQuotation(req.supabase, req.params.requestId, { accept: false, message: req.body.message });
            res.status(200).json({ success: true, message: "Your message has been sent", data });
        } catch (error) {
            next(error);
        }
    }
);

// POST /api/v1/service-requests (multipart/form-data, optional "file" or "files")
router.post(
    "/",
    submitLimiter,
    limitUpload,
    uploadRequestFile,
    createServiceRequestValidator,
    validateRequest,
    async (req, res, next) => {
        try {
            const { data: profile } = await supabaseAdmin
                .from("profiles")
                .select("full_name, email")
                .eq("id", req.user.id)
                .maybeSingle();

            const data = await service.createServiceRequest(
                req.supabase,
                { id: req.user.id, email: profile?.email || req.user.email, name: profile?.full_name },
                req.body,
                req.uploadedFiles || [],
                req.modelPicture
            );

            res.status(201).json({ success: true, message: "Request sent", data });
        } catch (error) {
            next(error);
        }
    }
);

module.exports = router;
