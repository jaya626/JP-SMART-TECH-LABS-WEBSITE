const crypto = require("crypto");
const express = require("express");

const env = require("../../config/env");
const { supabaseAdmin } = require("../../database/supabase");
const { notifyOrderPlaced, notifyStoreOfNewOrder } = require("../../services/orderEmails");

// Razorpay webhook: marks an order paid even when the customer closes the
// browser before the checkout page can confirm the payment.
//
// Set up in the Razorpay dashboard (Settings > Webhooks):
//   URL:    https://<backend>/api/v1/payments/razorpay/webhook
//   Secret: the same value as RAZORPAY_WEBHOOK_SECRET
//   Events: payment.captured, order.paid
//
// Mounted before express.json() in app.js: the signature is computed over
// the raw request body, so the body must not be parsed first.

const HANDLED_EVENTS = new Set(["payment.captured", "order.paid"]);

const isValidWebhookSignature = (rawBody, signature, secret = env.RAZORPAY_WEBHOOK_SECRET) => {
    if (!secret || typeof signature !== "string" || !Buffer.isBuffer(rawBody)) return false;

    const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
    const given = signature.trim().toLowerCase();

    return given.length === expected.length &&
        crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(given));
};

// Returns a short outcome string; throws only when Razorpay should retry.
const handleEvent = async (event) => {
    if (!HANDLED_EVENTS.has(event?.event)) return "ignored";

    const payment = event.payload?.payment?.entity;
    if (!payment?.id || !payment.order_id) return "ignored";

    const { data: record, error: findError } = await supabaseAdmin
        .from("payments")
        .select("order_id, amount_paise, payment_status")
        .eq("razorpay_order_id", payment.order_id)
        .maybeSingle();

    if (findError) throw findError;
    // Not one of ours (for example a payment link made in the dashboard).
    if (!record) return "unknown order";

    if (Number(record.amount_paise) !== Number(payment.amount)) {
        console.error("[RAZORPAY WEBHOOK] Amount mismatch for", payment.order_id, record.amount_paise, payment.amount);
        return "amount mismatch";
    }

    const { data: order, error: orderError } = await supabaseAdmin
        .from("orders")
        .select("id, user_id, order_number, total_paise, payment_method")
        .eq("id", record.order_id)
        .maybeSingle();

    if (orderError) throw orderError;
    if (!order) return "unknown order";

    const { data: result, error } = await supabaseAdmin.rpc("confirm_razorpay_payment", {
        p_order_id: order.id,
        p_user_id: order.user_id,
        p_razorpay_order_id: payment.order_id,
        p_razorpay_payment_id: payment.id,
        p_payment_method: payment.method || "other",
        p_metadata: {
            amount: payment.amount,
            fee: payment.fee || 0,
            tax: payment.tax || 0,
            bank: payment.bank || null,
            wallet: payment.wallet || null,
            vpa: payment.vpa || null,
            card_network: payment.card?.network || null,
            source: "webhook"
        }
    });

    if (error) throw error;

    if (result === "cancelled") {
        // Paid after the order was cancelled: the seller must refund it.
        console.error("[RAZORPAY WEBHOOK] Payment received for cancelled order", order.id, "- refund needed");
    } else if (!["captured", "partially_refunded", "refunded"].includes(record.payment_status)) {
        // First confirmation: the customer may have closed the page, so the
        // emails are sent from here.
        notifyOrderPlaced(order.user_id, order);
        notifyStoreOfNewOrder(order);
    }

    return result || "paid";
};

const router = express.Router();

router.post("/", express.raw({ type: "*/*", limit: "1mb" }), async (req, res) => {
    if (!env.RAZORPAY_WEBHOOK_SECRET) {
        return res.status(503).json({ success: false, message: "Webhook is not configured." });
    }

    if (!isValidWebhookSignature(req.body, req.get("x-razorpay-signature"))) {
        return res.status(400).json({ success: false, message: "Invalid signature." });
    }

    let event;
    try {
        event = JSON.parse(req.body.toString("utf8"));
    } catch {
        return res.status(400).json({ success: false, message: "Invalid JSON." });
    }

    try {
        const outcome = await handleEvent(event);
        return res.status(200).json({ success: true, outcome });
    } catch (error) {
        console.error("[RAZORPAY WEBHOOK] Failed:", error?.code, error?.message);
        // A 5xx makes Razorpay retry the event later.
        return res.status(500).json({ success: false, message: "Could not process the event." });
    }
});

module.exports = { router, isValidWebhookSignature, handleEvent };
