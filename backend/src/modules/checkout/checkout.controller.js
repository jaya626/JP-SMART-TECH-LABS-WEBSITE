const checkoutService = require("./checkout.service");
const { supabaseAdmin } = require("../../database/supabase");
const { notifyOrderPlaced, notifyStoreOfNewOrder } = require("../../services/orderEmails");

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
        const order = await checkoutService.placeOrder(req.supabase, user, req.body);

        // Online orders are emailed once the payment is confirmed.
        if (req.body.paymentMethod === "cod") {
            notifyOrderPlaced(req.user.id, { ...order, payment_method: "cod" });
            notifyStoreOfNewOrder({ ...order, payment_method: "cod" });
        }

        send(res, 201, "Order placed", order);
    } catch (error) {
        next(error);
    }
};

// POST /api/v1/checkout/orders/:orderId/payment/verify
const verifyPayment = async (req, res, next) => {
    try {
        const result = await checkoutService.verifyPayment(req.user.id, req.params.orderId, req.body);

        // Razorpay's own message may have confirmed (and emailed) it first.
        const { first_confirmation: first, ...answer } = result;

        if (first) {
            const { data: order } = await req.supabase
                .from("orders")
                .select("id, order_number, total_paise, payment_method")
                .eq("id", req.params.orderId)
                .maybeSingle();

            if (order) {
                notifyOrderPlaced(req.user.id, order);
                notifyStoreOfNewOrder(order);
            }
        }

        send(res, 200, "Payment confirmed", answer);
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
