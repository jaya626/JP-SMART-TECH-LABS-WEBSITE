// Display helpers shared by the customer account's order views.

export const ORDER_STATUS_LABELS = {
  pending: "Pending",
  confirmed: "Confirmed",
  processing: "Processing",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

// Orders that are still moving toward delivery.
export const ACTIVE_ORDER_STATUSES = ["pending", "confirmed", "processing", "shipped"];

export const formatPaise = (paise) =>
  "₹" +
  (Number(paise || 0) / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });

export const formatOrderDate = (value, withTime = false) =>
  value
    ? new Date(value).toLocaleString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
        ...(withTime ? { hour: "numeric", minute: "2-digit" } : {}),
      })
    : "—";

export const statusLabel = (status) =>
  ORDER_STATUS_LABELS[status] || (status ? status.charAt(0).toUpperCase() + status.slice(1) : "—");

export const paymentLabel = (status) => {
  if (!status) return "—";
  const text = String(status).replace(/_/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
};

// "Product name" or "Product name + 2 more"
export const orderTitle = (order) => {
  const items = order?.order_items || [];
  if (items.length === 0) return "Order";
  const first = items[0].product_name || "Product";
  return items.length > 1 ? `${first} + ${items.length - 1} more` : first;
};

export const orderNumber = (order) =>
  order?.order_number ? `#${order.order_number}` : `#${String(order?.id || "").slice(0, 8).toUpperCase()}`;
