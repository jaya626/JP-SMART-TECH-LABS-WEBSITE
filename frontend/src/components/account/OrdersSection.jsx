import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Package,
  Search,
  Eye,
  X,
  Truck,
  CheckCircle,
  Clock,
  MapPin,
  Loader2,
  RefreshCw,
  ShoppingBag,
} from "lucide-react";

import {
  formatPaise,
  formatOrderDate,
  statusLabel,
  paymentLabel,
  orderTitle,
  orderNumber,
} from "../../utils/orderFormat";

const TIMELINE = [
  { status: "pending", title: "Order Placed", description: "Your order has been received." },
  { status: "confirmed", title: "Confirmed", description: "Your order has been confirmed." },
  { status: "processing", title: "Processing", description: "Your product is being prepared." },
  { status: "shipped", title: "Shipped", description: "Your package has been dispatched." },
  { status: "delivered", title: "Delivered", description: "Your order has been delivered." },
];

const STAGE_INDEX = Object.fromEntries(TIMELINE.map((stage, index) => [stage.status, index]));

// Date each status was reached, from the order's status history.
const statusDates = (order) => {
  const dates = { pending: order.placed_at };
  for (const entry of order.order_status_history || []) {
    if (entry.new_status && !dates[entry.new_status]) {
      dates[entry.new_status] = entry.created_at;
    }
  }
  return dates;
};

const OrdersSection = ({ orders = [], isLoading, error, onRetry }) => {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [trackingOrder, setTrackingOrder] = useState(null);

  const counts = useMemo(() => {
    const byStatus = (status) => orders.filter((order) => order.status === status).length;
    return {
      processing: byStatus("pending") + byStatus("confirmed") + byStatus("processing"),
      shipped: byStatus("shipped"),
      delivered: byStatus("delivered"),
    };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const term = search.trim().toLowerCase();

    return orders.filter((order) => {
      const matchesSearch =
        !term ||
        orderNumber(order).toLowerCase().includes(term) ||
        (order.order_items || []).some((item) =>
          (item.product_name || "").toLowerCase().includes(term)
        );

      const matchesFilter = filter === "all" || order.status === filter;

      return matchesSearch && matchesFilter;
    });
  }, [orders, search, filter]);

  const trackingStage = trackingOrder ? STAGE_INDEX[trackingOrder.status] ?? 0 : 0;
  const trackingDates = trackingOrder ? statusDates(trackingOrder) : {};
  const trackingShipment = trackingOrder?.shipments?.[0];

  return (
    <div className="orders-section">

      {/* PAGE HEADING */}
      <div className="orders-page-heading">
        <div>
          <h2>My Orders</h2>
          <p>View and track all your purchases.</p>
        </div>

        <div className="orders-total-badge">
          <Package size={17} />
          {orders.length} {orders.length === 1 ? "Order" : "Orders"}
        </div>
      </div>

      {/* ORDER SUMMARY */}
      <div className="orders-summary-grid">
        <div className="orders-summary-card">
          <Package size={22} />
          <span>Total Orders</span>
          <h3>{orders.length}</h3>
        </div>

        <div className="orders-summary-card">
          <Clock size={22} />
          <span>Processing</span>
          <h3>{counts.processing}</h3>
        </div>

        <div className="orders-summary-card">
          <Truck size={22} />
          <span>Shipped</span>
          <h3>{counts.shipped}</h3>
        </div>

        <div className="orders-summary-card">
          <CheckCircle size={22} />
          <span>Delivered</span>
          <h3>{counts.delivered}</h3>
        </div>
      </div>

      {/* SEARCH AND FILTER */}
      <div className="orders-toolbar">
        <div className="orders-search">
          <Search size={18} />
          <input
            type="search"
            placeholder="Search by order number or product..."
            aria-label="Search orders"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>

        <select
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          aria-label="Filter orders by status"
        >
          <option value="all">All Orders</option>
          <option value="pending">Pending</option>
          <option value="confirmed">Confirmed</option>
          <option value="processing">Processing</option>
          <option value="shipped">Shipped</option>
          <option value="delivered">Delivered</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      {/* ORDERS TABLE */}
      <div className="orders-table-card">
        <div className="orders-table-heading">
          <div>
            <h3>Order History</h3>
            <p>Your purchases and payment information.</p>
          </div>
        </div>

        <div className="orders-table-scroll">
          {isLoading ? (
            <div className="account-state">
              <Loader2 size={26} className="account-spin" />
              <p>Loading your orders...</p>
            </div>
          ) : error ? (
            <div className="account-state error">
              <p>{error}</p>
              <button type="button" onClick={onRetry}>
                <RefreshCw size={15} /> Try Again
              </button>
            </div>
          ) : orders.length === 0 ? (
            <div className="orders-empty-state">
              <ShoppingBag size={35} />
              <h3>No orders yet</h3>
              <p>When you place an order, it will appear here.</p>
              <Link to="/shop" className="account-link-button">
                Go to Shop
              </Link>
            </div>
          ) : (
            <>
              <table className="customer-orders-table">
                <thead>
                  <tr>
                    <th>ORDER</th>
                    <th>PRODUCT</th>
                    <th>DATE</th>
                    <th>AMOUNT</th>
                    <th>STATUS</th>
                    <th>PAYMENT</th>
                    <th>ACTION</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredOrders.map((order) => (
                    <tr key={order.id}>
                      <td className="order-id">{orderNumber(order)}</td>

                      <td className="order-product">
                        <Package size={17} />
                        {orderTitle(order)}
                      </td>

                      <td>{formatOrderDate(order.placed_at)}</td>

                      <td className="order-amount">{formatPaise(order.total_paise)}</td>

                      <td>
                        <span className={`order-table-status ${order.status}`}>
                          {statusLabel(order.status)}
                        </span>
                      </td>

                      <td>
                        <span className={`order-payment-status ${String(order.payment_status || "").toLowerCase()}`}>
                          {paymentLabel(order.payment_status)}
                        </span>
                      </td>

                      <td>
                        <div className="order-action-buttons">
                          <button
                            type="button"
                            className="order-view-button"
                            onClick={() => setSelectedOrder(order)}
                            aria-label={`View order ${orderNumber(order)}`}
                            title="View Order"
                          >
                            <Eye size={17} />
                          </button>

                          {order.status !== "cancelled" && (
                            <button
                              type="button"
                              className="order-track-button"
                              onClick={() => setTrackingOrder(order)}
                              title="Track Order"
                              aria-label={`Track order ${orderNumber(order)}`}
                            >
                              <Truck size={17} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {filteredOrders.length === 0 && (
                <div className="orders-empty-state">
                  <Package size={35} />
                  <h3>No orders found</h3>
                  <p>Try another search or filter.</p>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* ORDER TRACKING MODAL */}
      {trackingOrder && (
        <div className="order-modal-overlay" onClick={() => setTrackingOrder(null)}>
          <div
            className="order-tracking-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Track your order"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="order-modal-header">
              <div>
                <h3>Track Your Order</h3>
                <p>{orderNumber(trackingOrder)}</p>
              </div>

              <button
                type="button"
                onClick={() => setTrackingOrder(null)}
                aria-label="Close tracking"
              >
                <X size={20} />
              </button>
            </div>

            <div className="tracking-product-card">
              <div className="tracking-product-icon">
                <Package size={25} />
              </div>

              <div>
                <strong>{orderTitle(trackingOrder)}</strong>
                <span>Order date: {formatOrderDate(trackingOrder.placed_at)}</span>
              </div>

              <span className={`order-table-status ${trackingOrder.status}`}>
                {statusLabel(trackingOrder.status)}
              </span>
            </div>

            {trackingShipment?.tracking_number || trackingShipment?.awb_number ? (
              <div className="tracking-demo-notice">
                <MapPin size={18} />
                <span>
                  {trackingShipment.courier_provider || "Courier"} · Tracking number{" "}
                  <strong>{trackingShipment.tracking_number || trackingShipment.awb_number}</strong>
                  {trackingShipment.estimated_delivery_at &&
                    ` · Expected by ${formatOrderDate(trackingShipment.estimated_delivery_at)}`}
                </span>
              </div>
            ) : null}

            <div className="tracking-timeline">
              {TIMELINE.map((stage, index) => {
                const completed = index <= trackingStage;
                const active = index === trackingStage;
                const reachedAt = completed ? trackingDates[stage.status] : null;

                return (
                  <div
                    className={
                      "tracking-timeline-item " +
                      (completed ? "completed " : "") +
                      (active ? "active" : "")
                    }
                    key={stage.status}
                  >
                    <div className="tracking-timeline-marker">
                      {completed ? <CheckCircle size={19} /> : <Clock size={19} />}
                    </div>

                    <div className="tracking-timeline-content">
                      <strong>{stage.title}</strong>
                      <p>
                        {stage.description}
                        {reachedAt && ` ${formatOrderDate(reachedAt, true)}`}
                      </p>
                      {active && (
                        <span className="tracking-current-label">Current Status</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              className="order-modal-close"
              onClick={() => setTrackingOrder(null)}
            >
              Close Tracking
            </button>
          </div>
        </div>
      )}

      {/* ORDER DETAILS MODAL */}
      {selectedOrder && (
        <div className="order-modal-overlay" onClick={() => setSelectedOrder(null)}>
          <div
            className="order-details-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Order details"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="order-modal-header">
              <div>
                <h3>Order Details</h3>
                <p>{orderNumber(selectedOrder)}</p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                aria-label="Close order details"
              >
                <X size={20} />
              </button>
            </div>

            {(selectedOrder.order_items || []).map((item) => (
              <div className="order-modal-product" key={item.id}>
                <Package size={27} />
                <div>
                  <strong>
                    {item.product_name}
                    {item.material_name ? ` · ${item.material_name}` : ""}
                  </strong>
                  <span>
                    {item.quantity} × {formatPaise(item.unit_price_paise)} ={" "}
                    {formatPaise(item.line_total_paise)}
                  </span>
                </div>
              </div>
            ))}

            <div className="order-modal-info">
              <span>Placed On</span>
              <strong>{formatOrderDate(selectedOrder.placed_at, true)}</strong>
            </div>

            <div className="order-modal-info">
              <span>Subtotal</span>
              <strong>{formatPaise(selectedOrder.subtotal_paise)}</strong>
            </div>

            {Number(selectedOrder.shipping_paise) > 0 && (
              <div className="order-modal-info">
                <span>Shipping</span>
                <strong>{formatPaise(selectedOrder.shipping_paise)}</strong>
              </div>
            )}

            {Number(selectedOrder.tax_paise) > 0 && (
              <div className="order-modal-info">
                <span>Tax</span>
                <strong>{formatPaise(selectedOrder.tax_paise)}</strong>
              </div>
            )}

            {Number(selectedOrder.discount_paise) > 0 && (
              <div className="order-modal-info">
                <span>Discount</span>
                <strong>−{formatPaise(selectedOrder.discount_paise)}</strong>
              </div>
            )}

            <div className="order-modal-info">
              <span>Order Total</span>
              <strong>{formatPaise(selectedOrder.total_paise)}</strong>
            </div>

            <div className="order-modal-info">
              <span>Order Status</span>
              <strong>{statusLabel(selectedOrder.status)}</strong>
            </div>

            <div className="order-modal-info">
              <span>Payment Status</span>
              <strong>{paymentLabel(selectedOrder.payment_status)}</strong>
            </div>

            {selectedOrder.payment_method === "cod" ? (
              <div className="order-modal-info">
                <span>Payment Method</span>
                <strong>Cash on Delivery</strong>
              </div>
            ) : selectedOrder.payments?.[0]?.payment_method && (
              <div className="order-modal-info">
                <span>Payment Method</span>
                <strong>{paymentLabel(selectedOrder.payments[0].payment_method)}</strong>
              </div>
            )}

            {selectedOrder.status === "cancelled" && selectedOrder.cancellation_reason && (
              <div className="order-modal-info">
                <span>Cancellation Reason</span>
                <strong>{selectedOrder.cancellation_reason}</strong>
              </div>
            )}

            {selectedOrder.shipping_address?.city && (
              <div className="order-modal-info">
                <span>Deliver To</span>
                <strong>
                  {[
                    selectedOrder.shipping_address.full_name,
                    selectedOrder.shipping_address.city,
                    selectedOrder.shipping_address.postal_code,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </strong>
              </div>
            )}

            <button
              type="button"
              className="order-modal-close"
              onClick={() => setSelectedOrder(null)}
            >
              Close
            </button>
          </div>
        </div>
      )}

    </div>
  );
};

export default OrdersSection;
