import { useState } from "react";
import {
  Package,
  Search,
  Eye,
  X,
  Truck,
  CheckCircle,
  Clock,
  CreditCard,
  MapPin,
  CalendarDays
} from "lucide-react";

const sampleOrders = [
  {
    id: "JP10245",
    product: "3D Printed Prototype",
    date: "25 Nov 2026",
    amount: 2500,
    status: "Delivered",
    payment: "Paid",
    method: "UPI"
  },
  {
    id: "JP10244",
    product: "PLA Filament - 1.75mm",
    date: "23 Nov 2026",
    amount: 850,
    status: "Processing",
    payment: "Paid",
    method: "Card"
  },
  {
    id: "JP10243",
    product: "Custom 3D Model",
    date: "20 Nov 2026",
    amount: 1800,
    status: "Shipped",
    payment: "Paid",
    method: "UPI"
  },
  {
    id: "JP10242",
    product: "PETG Filament - 1.75mm",
    date: "18 Nov 2026",
    amount: 1200,
    status: "Cancelled",
    payment: "Refunded",
    method: "UPI"
  }
];

const OrdersSection = () => {
  const [orders] = useState(sampleOrders);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All");
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [trackingOrder, setTrackingOrder] = useState(null);

  const filteredOrders = orders.filter((order) => {
    const matchesSearch =
      order.id.toLowerCase().includes(search.toLowerCase()) ||
      order.product.toLowerCase().includes(search.toLowerCase());

    const matchesFilter =
      filter === "All" || order.status === filter;

    return matchesSearch && matchesFilter;
  });

  const formatAmount = (amount) =>
    "₹" + amount.toLocaleString("en-IN");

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
          {orders.length} Orders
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
          <h3>
            {orders.filter(o => o.status === "Processing").length}
          </h3>
        </div>

        <div className="orders-summary-card">
          <Truck size={22} />
          <span>Shipped</span>
          <h3>
            {orders.filter(o => o.status === "Shipped").length}
          </h3>
        </div>

        <div className="orders-summary-card">
          <CheckCircle size={22} />
          <span>Delivered</span>
          <h3>
            {orders.filter(o => o.status === "Delivered").length}
          </h3>
        </div>

      </div>

      {/* SEARCH AND FILTER */}
      <div className="orders-toolbar">

        <div className="orders-search">
          <Search size={18} />

          <input
            type="text"
            placeholder="Search by order ID or product..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="All">All Orders</option>
          <option value="Processing">Processing</option>
          <option value="Shipped">Shipped</option>
          <option value="Delivered">Delivered</option>
          <option value="Cancelled">Cancelled</option>
        </select>

      </div>

      {/* ORDERS TABLE */}
      <div className="orders-table-card">

        <div className="orders-table-heading">
          <div>
            <h3>Order History</h3>
            <p>Your recent purchases and payment information.</p>
          </div>
        </div>

        <div className="orders-table-scroll">
          <table className="customer-orders-table">

            <thead>
              <tr>
                <th>ORDER ID</th>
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

                  <td className="order-id">
                    #{order.id}
                  </td>

                  <td className="order-product">
                    <Package size={17} />
                    {order.product}
                  </td>

                  <td>{order.date}</td>

                  <td className="order-amount">
                    {formatAmount(order.amount)}
                  </td>

                  <td>
                    <span className={
                      "order-table-status " +
                      order.status.toLowerCase()
                    }>
                      {order.status}
                    </span>
                  </td>

                  <td>
                    <span className={
                      "order-payment-status " +
                      order.payment.toLowerCase()
                    }>
                      {order.payment}
                    </span>
                  </td>

                  <td>
                    <div className="order-action-buttons">
                      <button
                        className="order-view-button"
                        onClick={() => setSelectedOrder(order)}
                        aria-label={`View order ${order.id}`}
                        title="View Order"
                      >
                        <Eye size={17} />
                      </button>

                      {order.status !== "Cancelled" && (
                        <button
                          className="order-track-button"
                          onClick={() => setTrackingOrder(order)}
                          title="Track Order"
                          aria-label={`Track order ${order.id}`}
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

        </div>
      </div>

      {/* ORDER TRACKING MODAL */}
      {trackingOrder && (
        <div
          className="order-modal-overlay"
          onClick={() => setTrackingOrder(null)}
        >
          <div
            className="order-tracking-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="order-modal-header">
              <div>
                <h3>Track Your Order</h3>
                <p>#{trackingOrder.id}</p>
              </div>

              <button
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
                <strong>{trackingOrder.product}</strong>
                <span>Order date: {trackingOrder.date}</span>
              </div>

              <span className={
                "order-table-status " +
                trackingOrder.status.toLowerCase()
              }>
                {trackingOrder.status}
              </span>
            </div>

            {trackingOrder.status === "Cancelled" ? (
              <div className="tracking-cancelled-message">
                <X size={25} />
                <strong>Order Cancelled</strong>
                <p>This order is no longer being processed.</p>
              </div>
            ) : (
              <>
                <div className="tracking-demo-notice">
                  <MapPin size={18} />
                  <span>
                    Sample tracking timeline. Live delivery updates
                    will be available after backend integration.
                  </span>
                </div>

                <div className="tracking-timeline">
                  {[
                    {
                      title: "Order Placed",
                      description: "Your order has been received.",
                      status: "All orders"
                    },
                    {
                      title: "Processing",
                      description: "Your product is being prepared.",
                      status: "Processing"
                    },
                    {
                      title: "Shipped",
                      description: "Your package has been dispatched.",
                      status: "Shipped"
                    },
                    {
                      title: "Out for Delivery",
                      description: "Your package is on its way.",
                      status: "Out for Delivery"
                    },
                    {
                      title: "Delivered",
                      description: "Your order has been delivered.",
                      status: "Delivered"
                    }
                  ].map((stage, index) => {
                    const currentStage = {
                      Processing: 1,
                      Shipped: 2,
                      Delivered: 4
                    }[trackingOrder.status] ?? 0;

                    const completed = index <= currentStage;
                    const active = index === currentStage;

                    return (
                      <div
                        className={
                          "tracking-timeline-item " +
                          (completed ? "completed " : "") +
                          (active ? "active" : "")
                        }
                        key={stage.title}
                      >
                        <div className="tracking-timeline-marker">
                          {completed
                            ? <CheckCircle size={19} />
                            : <Clock size={19} />
                          }
                        </div>

                        <div className="tracking-timeline-content">
                          <strong>{stage.title}</strong>
                          <p>{stage.description}</p>
                          {active && (
                            <span className="tracking-current-label">
                              Current Status
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            <button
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
        <div
          className="order-modal-overlay"
          onClick={() => setSelectedOrder(null)}
        >
          <div
            className="order-details-modal"
            onClick={(e) => e.stopPropagation()}
          >

            <div className="order-modal-header">
              <div>
                <h3>Order Details</h3>
                <p>#{selectedOrder.id}</p>
              </div>

              <button
                onClick={() => setSelectedOrder(null)}
                aria-label="Close order details"
              >
                <X size={20} />
              </button>
            </div>

            <div className="order-modal-product">
              <Package size={27} />
              <div>
                <strong>{selectedOrder.product}</strong>
                <span>Order placed on {selectedOrder.date}</span>
              </div>
            </div>

            <div className="order-modal-info">
              <span>Order Amount</span>
              <strong>{formatAmount(selectedOrder.amount)}</strong>
            </div>

            <div className="order-modal-info">
              <span>Order Status</span>
              <strong>{selectedOrder.status}</strong>
            </div>

            <div className="order-modal-info">
              <span>Payment Status</span>
              <strong>{selectedOrder.payment}</strong>
            </div>

            <div className="order-modal-info">
              <span>Payment Method</span>
              <strong>{selectedOrder.method}</strong>
            </div>

            <button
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

