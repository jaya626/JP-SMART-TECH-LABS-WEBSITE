const { supabaseAdmin } = require("../database/supabase");
const { isEmailConfigured, sendNotificationEmail } = require("./email.service");
const { notifySellers, notifyStockAfterOrder } = require("./sellerNotifications");
const { saveUpdate, saveOrderUpdate } = require("./customerNotifications");

// ==========================================
// ORDER NOTIFICATIONS
// The customer gets each update in the website's bell and by email. They
// are a courtesy: a delivery problem is logged and never fails the order
// action that triggered it. Call these without awaiting them.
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

// Checkout answers use order_id, order rows use id.
const orderIdOf = (order) => order.order_id || order.id || null;

const emailCustomer = async (userId, update) => {
    if (!isEmailConfigured()) return;
    const customer = await loadCustomer(userId);
    if (!customer?.email) return;
    await sendNotificationEmail({ to: customer.email, fullName: customer.full_name, ...update });
};

const sendAll = async (jobs) => {
    const results = await Promise.allSettled(jobs);
    results.forEach(({ reason }, index) => {
        if (reason) console.error(`[ORDER NOTIFY] Not sent by ${index ? "email" : "website"}:`, reason.message);
    });
};

// update: { subject, heading, message }
const deliver = async (userId, type, order, update) => {
    if (!userId) return;

    await sendAll([
        saveOrderUpdate(userId, type, {
            title: update.subject,
            message: update.message,
            orderId: orderIdOf(order)
        }),
        emailCustomer(userId, { ...update, actionLabel: "View my orders", actionPath: ORDERS_PATH })
    ]);
};

// The price of a custom request is ready, or has changed.
const notifyQuotationSent = (request) => sendAll([
    saveUpdate(request.user_id, "service_request_updated", {
        title: `Your quotation is ready: ${request.title}`,
        message: `${rupees(request.quoted_price_paise)} for request ${request.request_number}. Open My Requests to see it and go ahead.`,
        referenceType: "service_request",
        referenceId: request.id
    }),
    emailCustomer(request.user_id, {
        subject: `Your quotation for request ${request.request_number}`,
        heading: "Your quotation is ready",
        message:
            `We've prepared the quotation for "${request.title}" (${request.request_number}).\n\n` +
            `Total: ${rupees(request.quoted_price_paise)}\n\n` +
            (request.requirements?.quotation?.message ? `${request.requirements.quotation.message}\n\n` : "") +
            "See it, download the PDF and place your order from My Requests. You can also ask us for changes there.",
        actionLabel: "See the quotation",
        actionPath: "/customer-account?section=requests"
    })
]);

// Order placed (Cash on Delivery) or paid (online).
const notifyOrderPlaced = (userId, order) =>
    deliver(userId, "order_placed", order, {
        subject: `Order ${order.order_number} received`,
        heading: "Thank you for your order!",
        message:
            `We've received your order ${order.order_number}.\n\n` +
            `Total: ${rupees(order.total_paise)}\n` +
            `Payment: ${PAYMENT_LABELS[order.payment_method] || order.payment_method || "-"}\n\n` +
            "We'll email you again when it ships."
    });

// Status changed by the seller or cancelled by the customer.
const notifyOrderStatus = (userId, order, status, details = {}) => {
    const template = STATUS_MESSAGES[status];
    if (!template) return Promise.resolve();

    return deliver(userId, `order_${status}`, order, {
        subject: template.subject(order.order_number),
        heading: template.heading,
        message: `Order ${order.order_number}\n\n${template.body(details)}`
    });
};

const notifyRefund = (userId, order, amountPaise) =>
    deliver(userId, "refund_processed", order, {
        subject: `Refund for order ${order.order_number}`,
        heading: "Your refund is on its way",
        message:
            `We've issued a refund of ${rupees(amountPaise)} for order ${order.order_number}.\n\n` +
            "It usually reaches your original payment method within 5-7 working days."
    });

// ------------------------------------------
// To the store (website, email, Telegram, WhatsApp: see sellerNotifications.js)
// ------------------------------------------

const orderReference = (order) => ({ referenceType: "order", referenceId: orderIdOf(order) });

const notifyStoreOfNewOrder = (order) => Promise.all([
    notifySellers("orders", {
        title: `New order ${order.order_number}`,
        heading: "You have a new order",
        message:
            `Order ${order.order_number}\n\n` +
            `Total: ${rupees(order.total_paise)}\n` +
            `Payment: ${PAYMENT_LABELS[order.payment_method] || order.payment_method || "-"}\n\n` +
            "Open the order to confirm it.",
        ...orderReference(order)
    }),
    notifyStockAfterOrder(orderReference(order).referenceId)
]);

// A message from the contact page (already saved).
const notifyStoreOfEnquiry = ({ name, subject }) =>
    notifySellers("inbox", {
        title: "New customer enquiry",
        heading: "A customer sent an enquiry",
        message: `From: ${name}\nSubject: ${subject}\n\nThe full message is in your inbox.`
    });

// A quote request or bulk order enquiry (already saved). It is in the inbox
// too, but is announced once, as a Custom Studio request.
const notifyStoreOfCustomRequest = ({ request, name, isBulk }) =>
    notifySellers("custom", {
        title: `New ${isBulk ? "bulk order enquiry" : "custom request"} ${request.request_number}`,
        heading: isBulk ? "A customer sent a bulk order enquiry" : "A customer sent a custom request",
        message: `From: ${name}\nRequest: ${request.title}\n\nThe details and files are in Custom Studio.`,
        referenceType: "service_request",
        referenceId: request.id
    });

// The customer wants something different in the quotation.
const notifyStoreOfQuotationChanges = (request, message) =>
    notifySellers("custom", {
        title: `Changes asked for ${request.request_number}`,
        heading: "A customer asked for changes to a quotation",
        message: `Request: ${request.title}\n\n${message}\n\nOpen it in Custom Studio and send a new quotation.`,
        referenceType: "service_request",
        referenceId: request.id
    });

// Paid orders need a refund.
const notifyStoreOfCancellation = (order, reason) =>
    notifySellers("orders", {
        title: `Order ${order.order_number} cancelled by the customer`,
        heading: "A customer cancelled an order",
        message:
            `Order ${order.order_number} was cancelled by the customer.` +
            `${reason ? `\n\nReason: ${reason}` : ""}\n\n` +
            (order.refund_due
                ? `The order was paid online. Please issue the refund of ${rupees(order.total_paise)} ` +
                  "from the order page (Refund Payment)."
                : "No payment was taken."),
        ...orderReference(order)
    });

module.exports = {
    rupees,
    notifyStoreOfNewOrder,
    notifyStoreOfEnquiry,
    notifyStoreOfCustomRequest,
    notifyStoreOfQuotationChanges,
    notifyStoreOfCancellation,
    notifyOrderPlaced,
    notifyOrderStatus,
    notifyQuotationSent,
    notifyRefund
};
