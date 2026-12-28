const crypto = require("crypto");
const Razorpay = require("razorpay");

const env = require("../../config/env");
const { supabaseAdmin } = require("../../database/supabase");
const ApiError = require("../../utils/ApiError");

// Pricing, coupons, delivery charges, stock and order creation all happen in
// database functions (migration 034), so the amounts cannot be tampered with.
// This module adds the Razorpay steps, which need the secret key.

const isRazorpayConfigured = () => Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);

let razorpayClient = null;
const razorpay = () => {
    if (!razorpayClient) {
        razorpayClient = new Razorpay({ key_id: env.RAZORPAY_KEY_ID, key_secret: env.RAZORPAY_KEY_SECRET });
    }
    return razorpayClient;
};

// Database errors -> clear API errors.
const rpcFail = (error, fallback) => {
    if (process.env.NODE_ENV !== "production") {
        console.error(`[CHECKOUT] ${fallback}:`, error.code, error.message);
    }

    // RAISE EXCEPTION in the checkout functions: a message for the customer.
    if (error.code === "P0001") throw new ApiError(400, error.message);

    // Functions not created yet.
    if (["PGRST202", "42883", "42703"].includes(error.code)) {
        throw new ApiError(503, "Checkout is being set up. Please try again later.");
    }

    throw new ApiError(500, fallback);
};

const PAYMENT_LABELS = { cod: "Cash on Delivery", online: "Pay online" };

const getQuote = async (supabase, { postalCode, city, state, couponCode } = {}) => {
    const { data, error } = await supabase.rpc("checkout_quote", {
        p_postal_code: postalCode || null,
        p_city: city || null,
        p_state: state || null,
        p_coupon_code: couponCode || null
    });

    if (error) rpcFail(error, "Unable to price your cart");

    return {
        ...data,
        online_available: Boolean(data.online_enabled) && isRazorpayConfigured(),
        // Lets checkout explain a disabled option: switched off by the store,
        // or the payment gateway is not set up on the server yet.
        online_configured: isRazorpayConfigured(),
        cod_enabled: data.cod_enabled ?? Boolean(data.cod_available),
        payment_labels: PAYMENT_LABELS
    };
};

const placeOrder = async (supabase, user, { addressId, paymentMethod, couponCode, notes }) => {
    if (paymentMethod === "online" && !isRazorpayConfigured()) {
        throw new ApiError(400, "Online payment is not available right now. Please choose Cash on Delivery.");
    }

    const { data: order, error } = await supabase.rpc("place_order", {
        p_address_id: addressId,
        p_payment_method: paymentMethod,
        p_coupon_code: couponCode || null,
        p_notes: notes || null
    });

    if (error) rpcFail(error, "Unable to place your order");

    if (paymentMethod === "cod") return { ...order, payment: null };

    // Online: open a Razorpay order for the exact amount the database charged.
    let gatewayOrder;
    try {
        gatewayOrder = await razorpay().orders.create({
            amount: order.total_paise,
            currency: "INR",
            receipt: order.order_number,
            notes: { order_id: order.order_id, order_number: order.order_number }
        });

        const { error: attachError } = await supabaseAdmin.rpc("attach_razorpay_order", {
            p_order_id: order.order_id,
            p_razorpay_order_id: gatewayOrder.id,
            p_amount_paise: order.total_paise
        });

        if (attachError) throw attachError;
    } catch (gatewayError) {
        console.error("[CHECKOUT] Razorpay order failed:", gatewayError?.error?.description || gatewayError?.message);
        // Give the stock back; the cart is still there for another try.
        await supabase.rpc("cancel_unpaid_order", { p_order_id: order.order_id });
        throw new ApiError(502, "Unable to start the online payment. Please try again or choose Cash on Delivery.");
    }

    return {
        ...order,
        payment: {
            key_id: env.RAZORPAY_KEY_ID,
            razorpay_order_id: gatewayOrder.id,
            amount_paise: order.total_paise,
            currency: "INR",
            name: "JP SMART TECH LABS",
            description: `Order ${order.order_number}`,
            prefill: { name: user.name || "", email: user.email || "", contact: user.phone || "" }
        }
    };
};

// Razorpay signs "<order_id>|<payment_id>" with the key secret.
const isValidSignature = (razorpayOrderId, razorpayPaymentId, signature, secret = env.RAZORPAY_KEY_SECRET) => {
    if (!secret || typeof signature !== "string") return false;

    const expected = crypto.createHmac("sha256", secret).update(`${razorpayOrderId}|${razorpayPaymentId}`).digest("hex");
    const given = signature.toLowerCase();

    return given.length === expected.length &&
        crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(given));
};

// The page and Razorpay's webhook both confirm a payment; only the first
// one sends the emails.
const isPaymentRecorded = async (razorpayOrderId) => {
    const { data } = await supabaseAdmin
        .from("payments")
        .select("payment_status")
        .eq("razorpay_order_id", razorpayOrderId)
        .maybeSingle();

    return ["captured", "partially_refunded", "refunded"].includes(data?.payment_status);
};

const verifyPayment = async (userId, orderId, { razorpayOrderId, razorpayPaymentId, razorpaySignature }) => {
    if (!isRazorpayConfigured()) throw new ApiError(400, "Online payment is not available right now.");

    if (!isValidSignature(razorpayOrderId, razorpayPaymentId, razorpaySignature)) {
        throw new ApiError(400, "Payment could not be verified. If money was taken, contact us with your order number.");
    }

    // Double-check with Razorpay: right order, right state.
    let payment;
    try {
        payment = await razorpay().payments.fetch(razorpayPaymentId);
        if (payment.order_id !== razorpayOrderId) throw new Error("Payment is for a different order");
        if (payment.status === "authorized") {
            payment = await razorpay().payments.capture(razorpayPaymentId, payment.amount, payment.currency);
        }
        if (payment.status !== "captured") throw new Error(`Payment status is ${payment.status}`);
    } catch (gatewayError) {
        console.error("[CHECKOUT] Razorpay verify failed:", gatewayError?.error?.description || gatewayError?.message);
        throw new ApiError(400, "Payment was not completed. If money was taken, contact us with your order number.");
    }

    const alreadyConfirmed = await isPaymentRecorded(razorpayOrderId);

    const { data: result, error } = await supabaseAdmin.rpc("confirm_razorpay_payment", {
        p_order_id: orderId,
        p_user_id: userId,
        p_razorpay_order_id: razorpayOrderId,
        p_razorpay_payment_id: razorpayPaymentId,
        p_payment_method: payment.method || "other",
        p_metadata: { amount: payment.amount, fee: payment.fee || 0, tax: payment.tax || 0, bank: payment.bank || null, wallet: payment.wallet || null, vpa: payment.vpa || null, card_network: payment.card?.network || null }
    });

    if (error) rpcFail(error, "Payment received, but the order could not be updated. Please contact us.");

    if (result === "cancelled") {
        throw new ApiError(409, "Your payment arrived after the order was cancelled. We will refund it; please contact us with your order number.");
    }

    return { order_id: orderId, payment_status: "paid", first_confirmation: !alreadyConfirmed };
};

const cancelPayment = async (supabase, orderId) => {
    const { data, error } = await supabase.rpc("cancel_unpaid_order", { p_order_id: orderId });
    if (error) rpcFail(error, "Unable to cancel the order");
    return { order_id: orderId, cancelled: Boolean(data) };
};

module.exports = {
    razorpay,
    isRazorpayConfigured,
    isValidSignature,
    getQuote,
    placeOrder,
    verifyPayment,
    cancelPayment
};
