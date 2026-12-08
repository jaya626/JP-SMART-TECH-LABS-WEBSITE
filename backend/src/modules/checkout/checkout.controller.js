const checkoutService = require("./checkout.service");
const { supabaseAdmin } = require("../../database/supabase");

const send = (res, status, message, data) => res.status(status).json({ success: true, message, data });

// POST /api/v1/checkout/quote
const getQuote = async (req, res, next) => {
    try {
        send(res, 200, "Checkout quote", await checkoutService.getQuote(req.supabase, req.body));
    } catch (error) {
        next(error);
    }
};

// POST /api/v1/checkout/orders
const placeOrder = async (req, res, next) => {
    try {
        const { data: profile } = await supabaseAdmin
            .from("profiles")
            .select("full_name, email, phone")
            .eq("id", req.user.id)
            .maybeSingle();

        const user = { name: profile?.full_name, email: profile?.email || req.user.email, phone: profile?.phone };
        send(res, 201, "Order placed", await checkoutService.placeOrder(req.supabase, user, req.body));
    } catch (error) {
        next(error);
    }
};

// POST /api/v1/checkout/orders/:orderId/payment/verify
const verifyPayment = async (req, res, next) => {
    try {
        send(res, 200, "Payment confirmed", await checkoutService.verifyPayment(req.user.id, req.params.orderId, req.body));
    } catch (error) {
        next(error);
    }
};

// POST /api/v1/checkout/orders/:orderId/payment/cancel
const cancelPayment = async (req, res, next) => {
    try {
        send(res, 200, "Order cancelled", await checkoutService.cancelPayment(req.supabase, req.params.orderId));
    } catch (error) {
        next(error);
    }
};

module.exports = { getQuote, placeOrder, verifyPayment, cancelPayment };
