const express = require("express");
const { query } = require("express-validator");

const env = require("../../config/env");
const validateRequest = require("../../middleware/validateRequest");
const { unsubscribe } = require("../../services/customerNotifications");

// The unsubscribe address in offer emails. Mail apps send a POST here for
// their own "Unsubscribe" button (RFC 8058); opening it as a page goes to
// the site, where the customer confirms. It needs no sign-in: the link is
// signed for one customer, so it is mounted before the CSRF check.
const router = express.Router();

const link = [
    query("u").isUUID().withMessage("This unsubscribe link is not valid"),
    query("t").isString().matches(/^[\w-]{43}$/).withMessage("This unsubscribe link is not valid"),
    validateRequest
];

router.get("/", link, (req, res) => {
    res.redirect(302, `${env.FRONTEND_URL}/unsubscribe?u=${req.query.u}&t=${req.query.t}`);
});

router.post("/", link, async (req, res, next) => {
    try {
        res.json({
            success: true,
            message: "Unsubscribed from offer emails",
            data: await unsubscribe(req.query.u, req.query.t)
        });
    } catch (error) {
        next(error);
    }
});

module.exports = router;
