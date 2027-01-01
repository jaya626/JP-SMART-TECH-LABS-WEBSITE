const { body, param } = require("express-validator");

const validateRequest = require("../../middleware/validateRequest");

const { INDIAN_MOBILE, PHONE_MESSAGE, compactPhone } = require("../../utils/phone");

const updateProfileValidator = [
    body("fullName")
        .isString()
        .withMessage("Full name is required")
        .bail()
        .trim()
        .isLength({ min: 2, max: 100 })
        .withMessage("Full name must be 2 to 100 characters"),

    body("phone")
        .customSanitizer(compactPhone)
        .notEmpty()
        .withMessage("Phone number is required")
        .bail()
        .matches(INDIAN_MOBILE)
        .withMessage(PHONE_MESSAGE),

    body("organisation")
        .optional({ values: "null" })
        .isString()
        .withMessage("Organisation must be text")
        .bail()
        .trim()
        .isLength({ max: 150 })
        .withMessage("Organisation must be at most 150 characters"),

    validateRequest
];

const addressIdValidator = [
    param("addressId")
        .isUUID()
        .withMessage("Invalid address ID"),

    validateRequest
];

// Shared field rules. On update every field is optional.
const addressFieldRules = (optional) => {
    const field = (name) =>
        optional ? body(name).optional() : body(name);

    const text = (name, label, max, required = true) => {
        const chain = required
            ? field(name)
            : body(name).optional({ values: "null" });

        return chain
            .isString()
            .withMessage(`${label} must be text`)
            .bail()
            .trim()
            .isLength({ min: required ? 1 : 0, max })
            .withMessage(
                required
                    ? `${label} is required (up to ${max} characters)`
                    : `${label} must be at most ${max} characters`
            );
    };

    return [
        field("addressType")
            .isIn(["home", "work", "other"])
            .withMessage("Address type must be home, work or other"),

        text("fullName", "Full name", 100),

        field("phone")
            .customSanitizer(compactPhone)
            .matches(INDIAN_MOBILE)
            .withMessage(PHONE_MESSAGE),

        text("addressLine1", "Street address", 255),
        text("addressLine2", "Address line 2", 255, false),
        text("landmark", "Landmark", 150, false),
        text("city", "City", 100),
        text("state", "State", 100),

        field("postalCode")
            .customSanitizer((value) =>
                typeof value === "string" ? value.replace(/\s/g, "") : value
            )
            .matches(/^[1-9][0-9]{5}$/)
            .withMessage("Enter a valid 6-digit PIN code"),

        body("isDefault")
            .optional()
            .isBoolean()
            .withMessage("isDefault must be true or false")
            .toBoolean(),

        body("latitude")
            .optional({ values: "null" })
            .isFloat({ min: -90, max: 90 })
            .withMessage("Latitude must be between -90 and 90")
            .toFloat(),

        body("longitude")
            .optional({ values: "null" })
            .isFloat({ min: -180, max: 180 })
            .withMessage("Longitude must be between -180 and 180")
            .toFloat(),

        body().custom((value) => {
            const hasLat = value?.latitude !== undefined && value?.latitude !== null;
            const hasLng = value?.longitude !== undefined && value?.longitude !== null;

            if (hasLat !== hasLng) {
                throw new Error("Latitude and longitude must be sent together");
            }

            return true;
        })
    ];
};

const createAddressValidator = [
    ...addressFieldRules(false),
    validateRequest
];

const updateAddressValidator = [
    param("addressId")
        .isUUID()
        .withMessage("Invalid address ID"),

    ...addressFieldRules(true),
    validateRequest
];

const orderIdValidator = [
    param("orderId")
        .isUUID()
        .withMessage("Invalid order ID"),

    validateRequest
];

const cancelOrderValidator = [
    param("orderId")
        .isUUID()
        .withMessage("Invalid order ID"),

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

const readNotificationValidator = [
    body("id").optional().isUUID().withMessage("Invalid notification"),
    validateRequest
];

const preferencesValidator = [
    body(["offersEmail", "offersWeb"]).isBoolean({ strict: true }).withMessage("Choose on or off"),
    validateRequest
];

module.exports = {
    readNotificationValidator,
    preferencesValidator,
    cancelOrderValidator,
    orderIdValidator,
    updateProfileValidator,
    addressIdValidator,
    createAddressValidator,
    updateAddressValidator
};
