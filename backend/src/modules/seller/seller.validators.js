const { body, param, query } = require("express-validator");

const validateRequest = require("../../middleware/validateRequest");

const uuidParam = (name, label) =>
    param(name).isUUID().withMessage(`Invalid ${label} ID`);

const optionalText = (field, label, max) =>
    body(field)
        .optional({ values: "null" })
        .isString()
        .withMessage(`${label} must be text`)
        .bail()
        .trim()
        .isLength({ max })
        .withMessage(`${label} must be at most ${max} characters`);

const requiredText = (field, label, min, max, optional = false) =>
    (optional ? body(field).optional() : body(field))
        .isString()
        .withMessage(`${label} is required`)
        .bail()
        .trim()
        .isLength({ min, max })
        .withMessage(`${label} must be ${min} to ${max} characters`);

const PHONE_PATTERN = /^\+?[0-9]{10,15}$/;

// ==========================================
// PRODUCTS / INVENTORY
// ==========================================

const reorderImagesValidator = [
    uuidParam("productId", "product"),
    body("imageIds")
        .isArray({ min: 1, max: 50 })
        .withMessage("imageIds must be a non-empty list")
        .bail()
        .custom((ids) => ids.every((id) => typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id)))
        .withMessage("Invalid image ID"),
    validateRequest
];

const productIdParamValidator = [uuidParam("productId", "product"), validateRequest];

const adjustStockValidator = [
    uuidParam("productId", "product"),
    body("mode").isIn(["add", "remove", "set"]).withMessage("Mode must be add, remove or set"),
    body("quantity")
        .isInt({ min: 0, max: 1000000 })
        .withMessage("Quantity must be a whole number from 0 to 1,000,000")
        .toInt()
        .custom((value, { req }) => req.body.mode === "set" || value > 0)
        .withMessage("Quantity must be at least 1"),
    optionalText("reason", "Note", 300),
    validateRequest
];

const inventorySettingsValidator = [
    uuidParam("productId", "product"),
    body("lowStockThreshold")
        .optional()
        .isInt({ min: 0, max: 100000 })
        .withMessage("Low-stock alert must be a whole number from 0 to 100,000")
        .toInt(),
    body("trackInventory").optional().isBoolean().withMessage("trackInventory must be true or false").toBoolean(),
    validateRequest
];

// ==========================================
// CATEGORIES
// ==========================================

const categoryRules = (optional) => [
    requiredText("name", "Category name", 2, 100, optional),
    optionalText("description", "Description", 1000),
    body("imageUrl")
        .optional({ values: "falsy" })
        .isURL({ protocols: ["https", "http"], require_protocol: true })
        .withMessage("Image URL must be a full web address"),
    body("isActive").optional().isBoolean().withMessage("isActive must be true or false").toBoolean(),
    body("sortOrder").optional().isInt({ min: 0, max: 10000 }).withMessage("Sort order must be 0 or more").toInt()
];

const createCategoryValidator = [...categoryRules(false), validateRequest];
const updateCategoryValidator = [uuidParam("categoryId", "category"), ...categoryRules(true), validateRequest];
const categoryIdValidator = [uuidParam("categoryId", "category"), validateRequest];

// ==========================================
// COUPONS
// ==========================================

const couponRules = (optional) => {
    const field = (name) => (optional ? body(name).optional() : body(name));

    return [
        field("code")
            .isString()
            .withMessage("Coupon code is required")
            .bail()
            .trim()
            .toUpperCase()
            .matches(/^[A-Z0-9_-]{3,30}$/)
            .withMessage("Coupon code must be 3 to 30 letters, numbers, - or _"),
        optionalText("description", "Description", 300),
        field("discountType").isIn(["percentage", "fixed"]).withMessage("Discount type must be percentage or fixed"),
        field("discountValue")
            .isInt({ min: 1 })
            .withMessage("Discount must be more than zero")
            .toInt()
            .custom((value, { req }) => req.body.discountType !== "percentage" || value <= 10000)
            .withMessage("A percentage discount cannot be more than 100%"),
        body("maxDiscountPaise").optional({ values: "null" }).isInt({ min: 1 }).withMessage("Maximum discount must be more than zero").toInt(),
        body("minOrderPaise").optional().isInt({ min: 0 }).withMessage("Minimum order must be 0 or more").toInt(),
        body("maxUses").optional({ values: "null" }).isInt({ min: 1 }).withMessage("Usage limit must be at least 1").toInt(),
        body("maxUsesPerUser").optional().isInt({ min: 1, max: 100 }).withMessage("Uses per customer must be 1 to 100").toInt(),
        body("firstOrderOnly").optional().isBoolean().withMessage("firstOrderOnly must be true or false").toBoolean(),
        body("startsAt").optional().isISO8601().withMessage("Start date is not valid"),
        body("expiresAt")
            .optional({ values: "null" })
            .isISO8601()
            .withMessage("Expiry date is not valid")
            .bail()
            .custom((value, { req }) => !req.body.startsAt || new Date(value) > new Date(req.body.startsAt))
            .withMessage("Expiry date must be after the start date"),
        body("isActive").optional().isBoolean().withMessage("isActive must be true or false").toBoolean()
    ];
};

const createCouponValidator = [...couponRules(false), validateRequest];
const updateCouponValidator = [uuidParam("couponId", "coupon"), ...couponRules(true), validateRequest];
const couponIdValidator = [uuidParam("couponId", "coupon"), validateRequest];

// ==========================================
// HOME PAGE OFFER BANNERS (multipart form: every field arrives as text)
// ==========================================

const LINK_PATTERN = /^(\/(?!\/)[\w\-./?=&%#]*|https:\/\/[^\s]+)$/;

const bannerRules = () => [
    optionalText("title", "Title", 120),
    optionalText("subtitle", "Subtitle", 240),
    optionalText("buttonLabel", "Button text", 40),
    body("linkUrl")
        .optional({ values: "null" })
        .isString()
        .bail()
        .trim()
        .custom((value) => value === "" || (value.length <= 300 && LINK_PATTERN.test(value)))
        .withMessage("Link must be a page on this site (like /shop) or an https:// address"),
    body("couponId")
        .optional({ values: "null" })
        .custom((value) => value === "" || /^[0-9a-f-]{36}$/i.test(String(value)))
        .withMessage("Invalid coupon"),
    body("sortOrder")
        .optional({ values: "falsy" })
        .isInt({ min: 0, max: 999 })
        .withMessage("Order must be a number from 0 to 999")
        .toInt(),
    body("isActive")
        .optional()
        .isIn(["true", "false", true, false])
        .withMessage("isActive must be true or false")
        .customSanitizer((value) => value === true || value === "true"),
    ...["startsAt", "endsAt"].map((field) =>
        body(field)
            .optional({ values: "null" })
            .custom((value) => value === "" || !Number.isNaN(Date.parse(value)))
            .withMessage("Invalid date")
    ),
    body("endsAt").custom((value, { req }) => {
        if (!value || !req.body.startsAt) return true;
        if (Date.parse(value) <= Date.parse(req.body.startsAt)) throw new Error("End date must be after the start date");
        return true;
    })
];

const createBannerValidator = [...bannerRules(), validateRequest];
const updateBannerValidator = [uuidParam("bannerId", "banner"), ...bannerRules(), validateRequest];
const bannerIdValidator = [uuidParam("bannerId", "banner"), validateRequest];

// ==========================================
// INBOX / REVIEWS / CUSTOM REQUESTS
// ==========================================

const updateMessageValidator = [
    uuidParam("messageId", "message"),
    body("status").optional().isIn(["new", "in_progress", "responded", "closed", "spam"]).withMessage("Invalid message status"),
    optionalText("adminNotes", "Notes", 2000),
    validateRequest
];

const updateReviewValidator = [
    uuidParam("reviewId", "review"),
    body("status").optional().isIn(["pending", "approved", "rejected"]).withMessage("Invalid review status"),
    optionalText("sellerResponse", "Reply", 1000),
    validateRequest
];

// The lines are checked one by one when they are read (services/quotation.lines.js).
const quotationRules = (prefix = "") => [
    body(`${prefix}lines`).optional().isArray({ min: 1, max: 30 }).withMessage("A quotation needs 1 to 30 items"),
    body(`${prefix}validUntil`).optional({ values: "null" }).isISO8601().withMessage("Quotation validity date is not valid")
];

const updateCustomRequestValidator = [
    uuidParam("requestId", "request"),
    body("status")
        .optional()
        .isIn(["submitted", "under_review", "quoted", "approved", "in_progress", "completed", "rejected", "cancelled"])
        .withMessage("Invalid request status"),
    body("quotation").optional().isObject().withMessage("Quotation must be an object"),
    ...quotationRules("quotation."),
    optionalText("sellerNotes", "Notes", 2000),
    optionalText("rejectionReason", "Rejection reason", 500),
    validateRequest
];

const customRequestIdValidator = [uuidParam("requestId", "request"), validateRequest];
const previewQuotationValidator = [uuidParam("requestId", "request"), ...quotationRules(), validateRequest];

// ==========================================
// ORDERS
// ==========================================

const shipmentRules = (prefix) => [
    // Shadowfax pickup is not live yet: the store delivers orders itself for now.
    body(`${prefix}courierProvider`)
        .optional()
        .not().equals("shadowfax").withMessage("Shadowfax delivery is coming soon. Choose own delivery or another courier for now.")
        .bail()
        .isIn(["self", "other"]).withMessage("Delivery must be own delivery or another courier"),
    optionalText(`${prefix}courierName`, "Courier name", 100),
    optionalText(`${prefix}trackingNumber`, "Tracking number", 100),
    optionalText(`${prefix}awbNumber`, "AWB number", 100),
    body(`${prefix}shipmentStatus`)
        .optional()
        .isIn(["pending", "pickup_scheduled", "picked_up", "in_transit", "out_for_delivery", "delivered", "delivery_failed", "returned", "cancelled"])
        .withMessage("Invalid shipment status"),
    body(`${prefix}estimatedDeliveryAt`).optional({ values: "null" }).isISO8601().withMessage("Expected delivery date is not valid")
];

const updateOrderStatusValidator = [
    uuidParam("orderId", "order"),
    body("status").isIn(["confirmed", "processing", "shipped", "delivered", "cancelled"]).withMessage("Invalid order status"),
    optionalText("note", "Note", 500),
    optionalText("cancellationReason", "Cancellation reason", 500),
    body("shipment").optional().isObject().withMessage("Shipment must be an object"),
    ...shipmentRules("shipment."),
    validateRequest
];

const updateShipmentValidator = [uuidParam("orderId", "order"), ...shipmentRules(""), validateRequest];
const orderIdValidator = [uuidParam("orderId", "order"), validateRequest];

// Amount in paise; leave it out to refund everything not yet refunded.
const refundOrderValidator = [
    uuidParam("orderId", "order"),
    body("amountPaise")
        .optional({ values: "null" })
        .isInt({ min: 100, max: 100000000 })
        .withMessage("Refund amount must be at least 100 paise (Rs. 1)")
        .toInt(),
    body("reason")
        .optional({ values: "falsy" })
        .isString()
        .withMessage("Reason must be text")
        .bail()
        .trim()
        .isLength({ max: 500 })
        .withMessage("Reason must be at most 500 characters"),
    validateRequest
];

// ==========================================
// EXPENSES / ANALYTICS
// ==========================================

const EXPENSE_CATEGORIES = [
    "Raw Materials", "Rent", "Utilities", "Salaries", "Marketing", "Shipping",
    "Equipment", "Maintenance", "Software", "Packaging", "Taxes & Fees", "Other"
];

const expenseRules = (optional) => {
    const field = (name) => (optional ? body(name).optional() : body(name));

    return [
        field("category").isIn(EXPENSE_CATEGORIES).withMessage(`Category must be one of: ${EXPENSE_CATEGORIES.join(", ")}`),
        requiredText("description", "Description", 2, 255, optional),
        field("amountPaise").isInt({ min: 1, max: 100000000000 }).withMessage("Amount must be more than zero").toInt(),
        field("expenseDate").isISO8601({ strict: true }).withMessage("Expense date is not valid"),
        optionalText("paymentMethod", "Payment method", 30),
        optionalText("vendor", "Vendor", 150),
        optionalText("notes", "Notes", 1000)
    ];
};

const createExpenseValidator = [...expenseRules(false), validateRequest];
const updateExpenseValidator = [uuidParam("expenseId", "expense"), ...expenseRules(true), validateRequest];
const expenseIdValidator = [uuidParam("expenseId", "expense"), validateRequest];

const analyticsValidator = [
    query("period").optional().isIn(["weekly", "monthly", "yearly"]).withMessage("Period must be weekly, monthly or yearly"),
    validateRequest
];

// ==========================================
// STORE: SETTINGS / DELIVERY ZONES / PROFILE
// ==========================================

const readNotificationValidator = [
    body("id").optional().isUUID().withMessage("Invalid notification"),
    validateRequest
];

const testNotificationValidator = [
    body("channel").isIn(["device", "email", "telegram", "whatsapp"]).withMessage("Choose device, email, Telegram or WhatsApp"),
    validateRequest
];

// The address must be a public push service, never an internal one.
const deviceEndpoint = () =>
    body("endpoint")
        .isString()
        .isLength({ max: 2000 })
        .isURL({ protocols: ["https"], require_protocol: true, require_tld: true, allow_underscores: true })
        .custom((value) => !/^[\d.]+$|^\[/.test(new URL(value).hostname))
        .withMessage("Invalid device");

const saveDeviceValidator = [
    deviceEndpoint(),
    body("keys.p256dh").isString().matches(/^[\w-]{80,100}=*$/).withMessage("Invalid device"),
    body("keys.auth").isString().matches(/^[\w-]{16,40}=*$/).withMessage("Invalid device"),
    validateRequest
];
const removeDeviceValidator = [deviceEndpoint(), validateRequest];

const connectTelegramValidator = [
    body("code").isString().matches(/^[a-f0-9]{32}$/).withMessage("Invalid connection code"),
    validateRequest
];

const announceValidator = [
    body("kind").isIn(["coupon", "banner"]).withMessage("Choose a coupon or an offer"),
    body("id").isUUID().withMessage("Choose a coupon or an offer"),
    requiredText("title", "Title", 3, 120, false),
    requiredText("message", "Message", 5, 1000, false),
    body("channels.web").isBoolean({ strict: true }).withMessage("Choose where to send it"),
    body("channels.email").isBoolean({ strict: true }).withMessage("Choose where to send it"),
    validateRequest
];

const settingKeyValidator = (keys) => [
    param("key").isIn(keys).withMessage("Unknown settings group"),
    body().isObject().withMessage("Settings must be an object"),
    validateRequest
];

const zoneRules = (optional) => {
    const field = (name) => (optional ? body(name).optional() : body(name));

    return [
        requiredText("name", "Area name", 1, 100, optional),
        field("matchType").isIn(["state", "city", "pincode_prefix", "pincode"]).withMessage("Type must be state, city, pincode_prefix or pincode"),
        requiredText("matchValue", "Location", 1, 100, optional)
            .custom((value, { req }) => {
                const type = req.body.matchType;
                if (type === "pincode") return /^[1-9][0-9]{5}$/.test(value);
                if (type === "pincode_prefix") return /^[1-9][0-9]{0,5}$/.test(value);
                return true;
            })
            .withMessage("Enter a valid PIN code (6 digits) or PIN prefix (1 to 6 digits)"),
        field("chargePaise").isInt({ min: 0, max: 10000000 }).withMessage("Delivery charge must be 0 or more").toInt(),
        body("freeAbovePaise").optional({ values: "null" }).isInt({ min: 1 }).withMessage("Free-delivery amount must be more than zero").toInt(),
        body("minDays").optional().isInt({ min: 0, max: 60 }).withMessage("Minimum days must be 0 to 60").toInt(),
        field("maxDays")
            .isInt({ min: 0, max: 60 })
            .withMessage("Delivery days must be 0 to 60")
            .toInt()
            .custom((value, { req }) => req.body.minDays === undefined || value >= Number(req.body.minDays))
            .withMessage("Maximum days must be at least the minimum days"),
        body("codAvailable").optional().isBoolean().withMessage("codAvailable must be true or false").toBoolean(),
        body("isActive").optional().isBoolean().withMessage("isActive must be true or false").toBoolean()
    ];
};

const createZoneValidator = [...zoneRules(false), validateRequest];
const updateZoneValidator = [uuidParam("zoneId", "delivery location"), ...zoneRules(true), validateRequest];
const zoneIdValidator = [uuidParam("zoneId", "delivery location"), validateRequest];

const updateSellerProfileValidator = [
    requiredText("fullName", "Full name", 2, 100),
    body("phone")
        .optional({ values: "falsy" })
        .customSanitizer((value) => (typeof value === "string" ? value.replace(/[\s\-()]/g, "") : value))
        .matches(PHONE_PATTERN)
        .withMessage("Enter a valid phone number (10 to 15 digits)"),
    validateRequest
];

module.exports = {
    createBannerValidator,
    updateBannerValidator,
    bannerIdValidator,
    refundOrderValidator,
    EXPENSE_CATEGORIES,
    reorderImagesValidator,
    productIdParamValidator,
    adjustStockValidator,
    inventorySettingsValidator,
    createCategoryValidator,
    updateCategoryValidator,
    categoryIdValidator,
    couponIdValidator,
    createCouponValidator,
    updateCouponValidator,
    updateMessageValidator,
    updateReviewValidator,
    updateCustomRequestValidator,
    customRequestIdValidator,
    previewQuotationValidator,
    updateOrderStatusValidator,
    updateShipmentValidator,
    orderIdValidator,
    createExpenseValidator,
    updateExpenseValidator,
    expenseIdValidator,
    analyticsValidator,
    readNotificationValidator,
    testNotificationValidator,
    connectTelegramValidator,
    announceValidator,
    saveDeviceValidator,
    removeDeviceValidator,
    settingKeyValidator,
    createZoneValidator,
    updateZoneValidator,
    zoneIdValidator,
    updateSellerProfileValidator
};
