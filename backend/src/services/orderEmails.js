const { supabaseAdmin } = require("../database/supabase");
const { isEmailConfigured, sendNotificationEmail } = require("./email.service");

// ==========================================
// ORDER NOTIFICATION EMAILS
// Emails are a courtesy: a delivery problem is logged and never fails the
// order action that triggered it. Call these without awaiting them.
// ==========================================

const ORDERS_PATH = "/customer-account?section=orders";

const rupees = (paise) =>
    `Rs. ${(Number(paise || 0) / 100).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    })}`;

const PAYMENT_LABELS = { cod: "Cash on Delivery", online: "Paid online" };

const STATUS_MESSAGES = {
    confirmed: {
        subject: (number) => `Order ${number} confirmed`,
        heading: "Your order is confirmed",
        body: () => "We've confirmed your order and will start preparing it soon."
    },
    processing: {
        subject: (number) => `Order ${number} is being prepared`,
        heading: "We're preparing your order",
        body: () => "Your items are being made and packed."
    },
    shipped: {
        subject: (number) => `Order ${number} has shipped`,
        heading: "Your order is on its way",
        body: ({ shipment }) => {
            if (!shipment || shipment.courierProvider === "self") {
                return "Your order is out for delivery with our own delivery team. We will contact you on your phone number if needed.";
            }
            const courier = shipment.courierName ? ` with ${shipment.courierName}` : "";
            const tracking = shipment.trackingNumber
                ? `\n\nTracking number: ${shipment.trackingNumber}`
                : "";
            return `Your order has been shipped${courier}.${tracking}`;
        }
    },
    delivered: {
        subject: (number) => `Order ${number} delivered`,
        heading: "Your order has been delivered",
        body: () =>
            "We hope you love it! You can now rate your products and share photos or a video " +
            "from My Orders or the product page."
    },
    cancelled: {
        subject: (number) => `Order ${number} cancelled`,
        heading: "Your order has been cancelled",
        body: ({ reason, refundDue, refundPaise }) =>
            `Your order has been cancelled.${reason ? `\n\nReason: ${reason}` : ""}\n\n` +
            (refundDue
                ? `Your payment${refundPaise ? ` of ${rupees(refundPaise)}` : ""} will be refunded to your ` +
                  "original payment method. Refunds usually arrive within 5-7 working days."
                : "No payment was taken for this order.")
    }
};

const loadCustomer = async (userId) => {
    const { data } = await supabaseAdmin
        .from("profiles")
        .select("full_name, email")
        .eq("id", userId)
        .maybeSingle();

    return data;
};

const deliver = async (userId, build) => {
    if (!isEmailConfigured() || !userId) return;

    try {
        const customer = await loadCustomer(userId);
        if (!customer?.email) return;

        await sendNotificationEmail({ to: customer.email, fullName: customer.full_name, ...build() });
    } catch (error) {
        console.error("[ORDER EMAIL] Not sent:", error?.message);
    }
};

// Order placed (Cash on Delivery) or paid (online).
const notifyOrderPlaced = (userId, order) =>
    deliver(userId, () => ({
        subject: `Order ${order.order_number} received`,
        heading: "Thank you for your order!",
        message:
            `We've received your order ${order.order_number}.\n\n` +
            `Total: ${rupees(order.total_paise)}\n` +
            `Payment: ${PAYMENT_LABELS[order.payment_method] || order.payment_method || "-"}\n\n` +
            "We'll email you again when it ships.",
        actionLabel: "View my orders",
        actionPath: ORDERS_PATH
    }));

// Status changed by the seller or cancelled by the customer.
const notifyOrderStatus = (userId, order, status, details = {}) => {
    const template = STATUS_MESSAGES[status];
    if (!template) return Promise.resolve();

    return deliver(userId, () => ({
        subject: template.subject(order.order_number),
        heading: template.heading,
        message: `Order ${order.order_number}\n\n${template.body(details)}`,
        actionLabel: "View my orders",
        actionPath: ORDERS_PATH
    }));
};

const notifyRefund = (userId, order, amountPaise) =>
    deliver(userId, () => ({
        subject: `Refund for order ${order.order_number}`,
        heading: "Your refund is on its way",
        message:
            `We've issued a refund of ${rupees(amountPaise)} for order ${order.order_number}.\n\n` +
            "It usually reaches your original payment method within 5-7 working days.",
        actionLabel: "View my orders",
        actionPath: ORDERS_PATH
    }));

// One email to every active seller. Throws on a problem: callers log it.
const emailStore = async (email) => {
    const { data: staff } = await supabaseAdmin
        .from("profiles")
        .select("full_name, email")
        .in("role", ["seller", "admin"])
        .eq("is_active", true);

    await Promise.all((staff || []).filter((person) => person.email).map((person) =>
        sendNotificationEmail({ to: person.email, fullName: person.full_name, ...email })
    ));
};

// Seller > Settings > Notifications. On unless the seller switched it off.
const storeWants = async (setting) => {
    const { data } = await supabaseAdmin
        .from("store_settings")
        .select("value")
        .eq("key", "notifications")
        .maybeSingle();

    return data?.value?.[setting] !== false;
};

const notifyStoreOfNewOrder = async (order) => {
    if (!isEmailConfigured()) return;

    try {
        if (!(await storeWants("newOrders"))) return;

        await emailStore({
            subject: `New order ${order.order_number}`,
            heading: "You have a new order",
            message:
                `Order ${order.order_number}\n\n` +
                `Total: ${rupees(order.total_paise)}\n` +
                `Payment: ${PAYMENT_LABELS[order.payment_method] || order.payment_method || "-"}\n\n` +
                "Open the order to confirm it.",
            actionLabel: "Open orders",
            actionPath: "/seller/orders"
        });
    } catch (error) {
        console.error("[ORDER EMAIL] Store not told about new order:", error?.message);
    }
};

// A contact message, quote request or bulk order enquiry (already saved).
const notifyStoreOfEnquiry = async ({ name, subject }) => {
    if (!isEmailConfigured()) return;

    try {
        if (!(await storeWants("customerEnquiries"))) return;

        await emailStore({
            subject: "New customer enquiry",
            heading: "A customer sent an enquiry",
            message: `From: ${name}\nSubject: ${subject}\n\nThe full message is in your inbox.`,
            actionLabel: "Open inbox",
            actionPath: "/seller/inbox"
        });
    } catch (error) {
        console.error("[ORDER EMAIL] Store not told about enquiry:", error?.message);
    }
};

// Tells the store's sellers that a customer cancelled; paid orders need a refund.
const notifyStoreOfCancellation = async (order, reason) => {
    if (!isEmailConfigured()) return;

    try {
        const refundLine = order.refund_due
            ? `The order was paid online. Please issue the refund of ${rupees(order.total_paise)} ` +
              "from the order page (Refund Payment)."
            : "No payment was taken.";

        await emailStore({
            subject: `Order ${order.order_number} cancelled by the customer`,
            heading: "A customer cancelled an order",
            message:
                `Order ${order.order_number} was cancelled by the customer.` +
                `${reason ? `\n\nReason: ${reason}` : ""}\n\n${refundLine}`,
            actionLabel: "Open orders",
            actionPath: "/seller/orders"
        });
    } catch (error) {
        console.error("[ORDER EMAIL] Store not told about cancellation:", error?.message);
    }
};

module.exports = {
    rupees,
    notifyStoreOfNewOrder,
    notifyStoreOfEnquiry,
    notifyStoreOfCancellation,
    notifyOrderPlaced,
    notifyOrderStatus,
    notifyRefund
};
