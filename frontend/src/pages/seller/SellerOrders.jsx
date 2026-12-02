
import { useMemo, useState } from "react";
import {
  Search,
  Filter,
  Eye,
  Package,
  Clock3,
  CheckCircle2,
  Truck,
  XCircle,
  ShoppingBag,
  CalendarDays,
  MapPin,
  Phone,
  Mail,
  CreditCard,
  X,
  ClipboardList,
  ChevronRight,
  Copy,
  ExternalLink,
  PackageCheck,
} from "lucide-react";

import "../../styles/seller/seller-orders.css";

const initialOrders = [
  {
    id: "JP-ORD-202611-001",
    customer: "Arun Kumar",
    email: "arun.kumar@gmail.com",
    phone: "+91 9876543210",
    date: "2026-11-29",
    items: [
      {
        name: "PLA White Filament",
        category: "PLA",
        quantity: 2,
        price: 850,
      },
      {
        name: "Custom 3D Printed Model",
        category: "Custom Printing",
        quantity: 1,
        price: 1200,
      },
    ],
    subtotal: 2900,
    shipping: 100,
    discount: 0,
    total: 3000,
    paymentMethod: "UPI",
    paymentStatus: "Paid",
    status: "Pending",
    address:
      "No. 24, RS Puram, Coimbatore, Tamil Nadu - 641002, India",
    courier: "Shadowfax",
    trackingNumber: "",
    trackingStatus: "",
    trackingHistory: [],
  },
  {
    id: "JP-ORD-202611-002",
    customer: "Priya Sharma",
    email: "priya.sharma@gmail.com",
    phone: "+91 9876543211",
    date: "2026-11-28",
    items: [
      {
        name: "PETG Black Filament",
        category: "PETG",
        quantity: 3,
        price: 950,
      },
    ],
    subtotal: 2850,
    shipping: 100,
    discount: 150,
    total: 2800,
    paymentMethod: "Razorpay",
    paymentStatus: "Paid",
    status: "Processing",
    address:
      "Gandhipuram, Coimbatore, Tamil Nadu - 641012, India",
    courier: "Shadowfax",
    trackingNumber: "",
    trackingStatus: "",
    trackingHistory: [],
  },
  {
    id: "JP-ORD-202611-003",
    customer: "Rahul M",
    email: "rahul.m@gmail.com",
    phone: "+91 9876543212",
    date: "2026-11-27",
    items: [
      {
        name: "TPU Flexible Filament",
        category: "TPU",
        quantity: 1,
        price: 1450,
      },
      {
        name: "PVA Support Filament",
        category: "PVA",
        quantity: 1,
        price: 1250,
      },
    ],
    subtotal: 2700,
    shipping: 100,
    discount: 0,
    total: 2800,
    paymentMethod: "UPI",
    paymentStatus: "Paid",
    status: "In Transit",
    address:
      "Peelamedu, Coimbatore, Tamil Nadu - 641004, India",
    courier: "Shadowfax",
    trackingNumber: "SF123456789",
    trackingStatus: "In Transit",
    trackingHistory: [
      {
        status: "Shipment Created",
        date: "2026-11-27",
        location: "Coimbatore",
      },
      {
        status: "Picked Up",
        date: "2026-11-28",
        location: "Coimbatore Hub",
      },
      {
        status: "In Transit",
        date: "2026-11-29",
        location: "Regional Sorting Hub",
      },
    ],
  },
  {
    id: "JP-ORD-202611-004",
    customer: "Sneha R",
    email: "sneha.r@gmail.com",
    phone: "+91 9876543213",
    date: "2026-11-26",
    items: [
      {
        name: "Custom Engineering Prototype",
        category: "Prototyping",
        quantity: 1,
        price: 4500,
      },
    ],
    subtotal: 4500,
    shipping: 150,
    discount: 200,
    total: 4450,
    paymentMethod: "Razorpay",
    paymentStatus: "Paid",
    status: "Completed",
    address:
      "Saravanampatti, Coimbatore, Tamil Nadu - 641035, India",
    courier: "Shadowfax",
    trackingNumber: "SF987654321",
    trackingStatus: "Delivered",
    trackingHistory: [
      {
        status: "Shipment Created",
        date: "2026-11-26",
        location: "Coimbatore",
      },
      {
        status: "Picked Up",
        date: "2026-11-27",
        location: "Coimbatore Hub",
      },
      {
        status: "In Transit",
        date: "2026-11-28",
        location: "Regional Sorting Hub",
      },
      {
        status: "Delivered",
        date: "2026-11-29",
        location: "Coimbatore",
      },
    ],
  },
  {
    id: "JP-ORD-202611-005",
    customer: "Vikram S",
    email: "vikram.s@gmail.com",
    phone: "+91 9876543214",
    date: "2026-11-25",
    items: [
      {
        name: "PLA Black Filament",
        category: "PLA",
        quantity: 2,
        price: 850,
      },
    ],
    subtotal: 1700,
    shipping: 100,
    discount: 0,
    total: 1800,
    paymentMethod: "Cash on Delivery",
    paymentStatus: "Pending",
    status: "Confirmed",
    address:
      "Saibaba Colony, Coimbatore, Tamil Nadu - 641011, India",
    courier: "Shadowfax",
    trackingNumber: "",
    trackingStatus: "",
    trackingHistory: [],
  },
  {
    id: "JP-ORD-202611-006",
    customer: "Karthik P",
    email: "karthik.p@gmail.com",
    phone: "+91 9876543215",
    date: "2026-11-24",
    items: [
      {
        name: "Custom 3D Printed Model",
        category: "Custom Printing",
        quantity: 1,
        price: 2200,
      },
    ],
    subtotal: 2200,
    shipping: 100,
    discount: 0,
    total: 2300,
    paymentMethod: "UPI",
    paymentStatus: "Paid",
    status: "Cancelled",
    address:
      "Avinashi Road, Coimbatore, Tamil Nadu - 641018, India",
    courier: "Shadowfax",
    trackingNumber: "",
    trackingStatus: "",
    trackingHistory: [],
  },
];

const orderStatuses = [
  "Pending",
  "Confirmed",
  "Processing",
  "Ready to Ship",
  "Shipped",
  "In Transit",
  "Cancelled",
];

function SellerOrders() {
  const [orders, setOrders] = useState(initialOrders);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [paymentFilter, setPaymentFilter] = useState("All");
  const [selectedOrder, setSelectedOrder] = useState(null);

  const stats = useMemo(
    () => ({
      total: orders.length,
      pending: orders.filter((o) => o.status === "Pending").length,
      processing: orders.filter((o) =>
        ["Processing", "Confirmed", "Ready to Ship"].includes(o.status)
      ).length,
      shipped: orders.filter((o) =>
        ["Shipped", "In Transit"].includes(o.status)
      ).length,
      completed: orders.filter((o) => o.status === "Completed").length,
    }),
    [orders]
  );

  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      const search = searchTerm.toLowerCase();

      const matchesSearch =
        order.id.toLowerCase().includes(search) ||
        order.customer.toLowerCase().includes(search) ||
        order.email.toLowerCase().includes(search) ||
        order.items.some((item) =>
          item.name.toLowerCase().includes(search)
        ) ||
        (order.trackingNumber || "").toLowerCase().includes(search);

      const matchesStatus =
        statusFilter === "All" || order.status === statusFilter;

      const matchesPayment =
        paymentFilter === "All" ||
        order.paymentStatus === paymentFilter;

      return matchesSearch && matchesStatus && matchesPayment;
    });
  }, [orders, searchTerm, statusFilter, paymentFilter]);

  const formatCurrency = (amount) =>
    `₹${Number(amount).toLocaleString("en-IN")}`;

  const formatDate = (date) => {
    if (!date) return "â€”";

    return new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  const getStatusClass = (status) =>
    status.toLowerCase().replaceAll(" ", "-");

  const updateOrderStatus = (id, newStatus) => {
    // Completed is reserved for confirmed Shadowfax delivery updates.
    if (newStatus === "Completed") return;

    setOrders((current) =>
      current.map((order) =>
        order.id === id ? { ...order, status: newStatus } : order
      )
    );

    setSelectedOrder((current) =>
      current?.id === id
        ? { ...current, status: newStatus }
        : current
    );
  };

  const updatePaymentStatus = (id, newStatus) => {
    setOrders((current) =>
      current.map((order) =>
        order.id === id
          ? { ...order, paymentStatus: newStatus }
          : order
      )
    );

    setSelectedOrder((current) =>
      current?.id === id
        ? { ...current, paymentStatus: newStatus }
        : current
    );
  };

  const getTimelineSteps = (status) => {
    const steps = [
      "Pending",
      "Confirmed",
      "Processing",
      "Ready to Ship",
      "Shipped",
      "In Transit",
      "Completed",
    ];

    if (status === "Cancelled") return [];

    const currentIndex = steps.indexOf(status);

    return steps.map((step, index) => ({
      label: step,
      completed: index <= currentIndex,
      current: index === currentIndex,
    }));
  };

  const copyTrackingNumber = async (trackingNumber) => {
    if (!trackingNumber) return;

    try {
      await navigator.clipboard.writeText(trackingNumber);
      window.alert("Tracking number copied.");
    } catch {
      window.alert("Unable to copy the tracking number.");
    }
  };

  const getTrackingStatus = (order) => {
    if (order.status === "Completed") return "Delivered";
    if (order.status === "In Transit") return "In Transit";
    if (order.status === "Shipped") return "Shipped";
    return order.trackingStatus || "Not Shipped";
  };

  return (
    <div className="seller-orders-page">
      {/* PAGE HEADER */}
      <div className="seller-orders-header">
        <div>
          <span className="orders-eyebrow">SALES MANAGEMENT</span>
          <h1>Order Management</h1>
          <p>
            Manage customer orders, Shadowfax shipments and delivery progress.
          </p>
        </div>
      </div>

      {/* STATISTICS */}
      <div className="orders-stats-grid">
        <div className="orders-stat-card">
          <div className="orders-stat-icon purple">
            <ShoppingBag size={21} />
          </div>
          <div>
            <span>Total Orders</span>
            <h2>{stats.total}</h2>
          </div>
        </div>

        <div className="orders-stat-card">
          <div className="orders-stat-icon orange">
            <Clock3 size={21} />
          </div>
          <div>
            <span>Pending Orders</span>
            <h2>{stats.pending}</h2>
          </div>
        </div>

        <div className="orders-stat-card">
          <div className="orders-stat-icon blue">
            <Package size={21} />
          </div>
          <div>
            <span>Processing</span>
            <h2>{stats.processing}</h2>
          </div>
        </div>

        <div className="orders-stat-card">
          <div className="orders-stat-icon cyan">
            <Truck size={21} />
          </div>
          <div>
            <span>Shipped / In Transit</span>
            <h2>{stats.shipped}</h2>
          </div>
        </div>

        <div className="orders-stat-card">
          <div className="orders-stat-icon green">
            <PackageCheck size={21} />
          </div>
          <div>
            <span>Completed</span>
            <h2>{stats.completed}</h2>
          </div>
        </div>
      </div>

      {/* ORDER TABLE CARD */}
      <div className="orders-content-card">
        <div className="orders-content-heading">
          <div>
            <h2>All Orders</h2>
            <p>View and manage customer purchases</p>
          </div>

          <span className="orders-count-label">
            {filteredOrders.length} Orders
          </span>
        </div>

        {/* FILTERS */}
        <div className="orders-toolbar">
          <div className="orders-search">
            <Search size={18} />
            <input
              type="text"
              placeholder="Search order ID, customer, product or AWB..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          <div className="orders-filter">
            <Filter size={16} />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="All">All Order Status</option>
              {[
                ...orderStatuses,
                "Completed",
              ].map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </div>

          <div className="orders-filter">
            <CreditCard size={16} />
            <select
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value)}
            >
              <option value="All">All Payments</option>
              <option value="Paid">Paid</option>
              <option value="Pending">Payment Pending</option>
            </select>
          </div>
        </div>

        {/* ORDERS TABLE */}
        <div className="orders-table-wrapper">
          <table className="orders-table">
            <thead>
              <tr>
                <th>Order ID</th>
                <th>Customer</th>
                <th>Order Date</th>
                <th>Items</th>
                <th>Total Amount</th>
                <th>Payment</th>
                <th>Order Status</th>
                <th>Action</th>
              </tr>
            </thead>

            <tbody>
              {filteredOrders.map((order) => (
                <tr key={order.id}>
                  <td>
                    <strong className="orders-id">{order.id}</strong>
                  </td>

                  <td>
                    <div className="orders-customer">
                      <strong>{order.customer}</strong>
                      <span>{order.email}</span>
                    </div>
                  </td>

                  <td>
                    <span className="orders-date">
                      <CalendarDays size={14} />
                      {formatDate(order.date)}
                    </span>
                  </td>

                  <td>
                    <span className="orders-items-count">
                      {order.items.reduce(
                        (total, item) => total + item.quantity,
                        0
                      )}{" "}
                      item(s)
                    </span>
                  </td>

                  <td>
                    <strong className="orders-amount">
                      {formatCurrency(order.total)}
                    </strong>
                  </td>

                  <td>
                    <span
                      className={`orders-payment ${order.paymentStatus.toLowerCase()}`}
                    >
                      {order.paymentStatus}
                    </span>
                  </td>

                  <td>
                    <span
                      className={`orders-status ${getStatusClass(order.status)}`}
                    >
                      {order.status}
                    </span>
                  </td>

                  <td>
                    <button
                      className="orders-view-btn"
                      title="View order details"
                      onClick={() => setSelectedOrder(order)}
                    >
                      <Eye size={17} />
                    </button>
                  </td>
                </tr>
              ))}

              {filteredOrders.length === 0 && (
                <tr>
                  <td colSpan="8">
                    <div className="orders-empty-state">
                      <ShoppingBag size={35} />
                      <h3>No orders found</h3>
                      <p>Try changing your search or filters.</p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ORDER DETAILS MODAL */}
      {selectedOrder && (
        <div
          className="orders-modal-overlay"
          onClick={() => setSelectedOrder(null)}
        >
          <div
            className="orders-details-modal"
            onClick={(e) => e.stopPropagation()}
          >
            {/* MODAL HEADER */}
            <div className="orders-modal-header">
              <div>
                <span>ORDER DETAILS</span>
                <h2>{selectedOrder.id}</h2>
                <p>Placed on {formatDate(selectedOrder.date)}</p>
              </div>

              <button
                className="orders-modal-close"
                onClick={() => setSelectedOrder(null)}
                aria-label="Close order details"
              >
                <X size={21} />
              </button>
            </div>

            <div className="orders-modal-body">
              {/* CUSTOMER DETAILS */}
              <div className="orders-section-title">
                <ClipboardList size={17} />
                Customer Information
              </div>

              <div className="orders-customer-details">
                <div>
                  <strong>{selectedOrder.customer}</strong>
                </div>

                <div>
                  <Mail size={15} />
                  <span>{selectedOrder.email}</span>
                </div>

                <div>
                  <Phone size={15} />
                  <span>{selectedOrder.phone}</span>
                </div>

                <div>
                  <MapPin size={15} />
                  <span>{selectedOrder.address}</span>
                </div>
              </div>

              {/* PRODUCTS */}
              <div className="orders-section-title">
                <Package size={17} />
                Ordered Products
              </div>

              <div className="orders-product-list">
                {selectedOrder.items.map((item, index) => (
                  <div
                    className="orders-product-row"
                    key={`${item.name}-${index}`}
                  >
                    <div className="orders-product-icon">
                      <Package size={20} />
                    </div>

                    <div className="orders-product-info">
                      <strong>{item.name}</strong>
                      <span>
                        {item.category} Â· Qty: {item.quantity}
                      </span>
                    </div>

                    <strong className="orders-product-price">
                      {formatCurrency(item.price * item.quantity)}
                    </strong>
                  </div>
                ))}
              </div>

              {/* PRICE SUMMARY */}
              <div className="orders-price-summary">
                <div>
                  <span>Subtotal</span>
                  <strong>{formatCurrency(selectedOrder.subtotal)}</strong>
                </div>

                <div>
                  <span>Shipping</span>
                  <strong>{formatCurrency(selectedOrder.shipping)}</strong>
                </div>

                <div>
                  <span>Discount</span>
                  <strong className="orders-discount">
                    -{formatCurrency(selectedOrder.discount)}
                  </strong>
                </div>

                <div className="orders-grand-total">
                  <span>Total Amount</span>
                  <strong>{formatCurrency(selectedOrder.total)}</strong>
                </div>
              </div>

              {/* PAYMENT INFORMATION */}
              <div className="orders-section-title">
                <CreditCard size={17} />
                Payment Information
              </div>

              <div className="orders-payment-details">
                <div>
                  <span>Payment Method</span>
                  <strong>{selectedOrder.paymentMethod}</strong>
                </div>

                <div>
                  <span>Payment Status</span>
                  <select
                    value={selectedOrder.paymentStatus}
                    onChange={(e) =>
                      updatePaymentStatus(
                        selectedOrder.id,
                        e.target.value
                      )
                    }
                  >
                    <option value="Paid">Paid</option>
                    <option value="Pending">Pending</option>
                  </select>
                </div>
              </div>

              {/* SHADOWFAX TRACKING */}
              <div className="orders-section-title">
                <Truck size={17} />
                Shadowfax Shipment Tracking
              </div>

              <div className="shadowfax-tracking-card">
                <div className="shadowfax-tracking-header">
                  <div className="shadowfax-courier-brand">
                    <div className="shadowfax-logo-icon">
                      <Truck size={19} />
                    </div>
                    <div>
                      <span>COURIER PARTNER</span>
                      <strong>Shadowfax</strong>
                    </div>
                  </div>

                  <span
                    className={`shadowfax-tracking-badge ${getStatusClass(
                      getTrackingStatus(selectedOrder)
                    )}`}
                  >
                    {getTrackingStatus(selectedOrder)}
                  </span>
                </div>

                <div className="shadowfax-tracking-number">
                  <div>
                    <span>AWB / TRACKING NUMBER</span>
                    <strong>
                      {selectedOrder.trackingNumber || "Not assigned yet"}
                    </strong>
                  </div>

                  {selectedOrder.trackingNumber && (
                    <button
                      type="button"
                      title="Copy tracking number"
                      onClick={() =>
                        copyTrackingNumber(selectedOrder.trackingNumber)
                      }
                    >
                      <Copy size={15} />
                    </button>
                  )}
                </div>

                {selectedOrder.trackingNumber ? (
                  <>
                    <div className="shadowfax-tracking-history-heading">
                      Tracking History
                    </div>

                    {selectedOrder.trackingHistory?.length > 0 ? (
                      <div className="shadowfax-tracking-history">
                        {selectedOrder.trackingHistory.map((event, index) => (
                          <div
                            className="shadowfax-tracking-event"
                            key={`${event.status}-${index}`}
                          >
                            <div className="shadowfax-event-marker">
                              <CheckCircle2 size={16} />
                            </div>

                            <div className="shadowfax-event-content">
                              <strong>{event.status}</strong>
                              <span>{event.location}</span>
                              <small>{formatDate(event.date)}</small>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="shadowfax-no-tracking">
                        Shipment created. Tracking events will appear here
                        when received from Shadowfax.
                      </p>
                    )}

                    <div className="shadowfax-tracking-note">
                      <ExternalLink size={14} />
                      Live tracking will be enabled after Shadowfax API
                      integration.
                    </div>
                  </>
                ) : (
                  <div className="shadowfax-no-shipment">
                    <Package size={22} />
                    <strong>Shipment not created yet</strong>
                    <p>
                      Shadowfax tracking information will appear after the
                      order is shipped and an AWB number is assigned.
                    </p>
                  </div>
                )}
              </div>

              {/* ORDER TIMELINE */}
              <div className="orders-section-title">
                <ClipboardList size={17} />
                Order Progress
              </div>

              {selectedOrder.status === "Cancelled" ? (
                <div className="orders-cancelled-notice">
                  <XCircle size={19} />
                  This order has been cancelled.
                </div>
              ) : (
                <div className="orders-timeline">
                  {getTimelineSteps(selectedOrder.status).map(
                    (step, index) => (
                      <div
                        className={`orders-timeline-step ${
                          step.completed ? "completed" : ""
                        } ${step.current ? "current" : ""}`}
                        key={step.label}
                      >
                        <div className="orders-timeline-marker">
                          {step.completed ? (
                            <CheckCircle2 size={17} />
                          ) : (
                            <span>{index + 1}</span>
                          )}
                        </div>

                        <div className="orders-timeline-label">
                          <strong>{step.label}</strong>
                          {step.current && <small>Current status</small>}
                          {step.label === "Completed" && (
                            <small>Confirmed delivery by Shadowfax</small>
                          )}
                        </div>

                        {index < 6 && (
                          <div className="orders-timeline-line" />
                        )}
                      </div>
                    )
                  )}
                </div>
              )}

              {/* UPDATE ORDER STATUS */}
              <div className="orders-update-status">
                <div>
                  <label htmlFor="update-order-status">
                    Update Order Status
                  </label>
                  <small>
                    Completed is updated automatically after courier delivery
                    confirmation.
                  </small>
                </div>

                <select
                  id="update-order-status"
                  value={selectedOrder.status}
                  disabled={selectedOrder.status === "Completed"}
                  onChange={(e) =>
                    updateOrderStatus(selectedOrder.id, e.target.value)
                  }
                >
                  {orderStatuses.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                  {selectedOrder.status === "Completed" && (
                    <option value="Completed">Completed</option>
                  )}
                </select>
              </div>

              {selectedOrder.status === "Completed" && (
                <div className="orders-completed-notice">
                  <CheckCircle2 size={17} />
                  <span>
                    This order has been completed following delivery
                    confirmation.
                  </span>
                </div>
              )}
            </div>

            <div className="orders-modal-footer">
              <button
                className="orders-modal-done"
                onClick={() => setSelectedOrder(null)}
              >
                Done
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default SellerOrders;

