import { useCallback, useEffect, useMemo, useState } from "react";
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
  PackageCheck,
  Loader2,
  RefreshCw,
} from "lucide-react";

import "../../styles/seller/seller-orders.css";
import {
  getSellerOrders,
  getSellerOrder,
  updateOrderStatus as saveOrderStatus,
  updateOrderShipment,
} from "../../services/sellerService";
import { getApiErrorMessage } from "../../services/api";
import { formatDate as formatDateTime, formatRupees, titleCase, toDateInput } from "../../utils/sellerFormat";
import { SellerError, SellerLoading, SellerNotice } from "../../components/seller/SellerState";

const STATUS_LABELS = {
  pending: "Pending",
  confirmed: "Confirmed",
  processing: "Processing",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

// Same steps the API allows.
const NEXT_STATUSES = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["processing", "cancelled"],
  processing: ["shipped", "cancelled"],
  shipped: ["delivered"],
  delivered: [],
  cancelled: [],
};

const TIMELINE = ["pending", "confirmed", "processing", "shipped", "delivered"];

const PAYMENT_LABELS = {
  pending: "Pending",
  paid: "Paid",
  failed: "Failed",
  partially_refunded: "Partly Refunded",
  refunded: "Refunded",
};

const SHIPMENT_STATUSES = [
  "pickup_scheduled",
  "picked_up",
  "in_transit",
  "out_for_delivery",
  "delivery_failed",
  "returned",
];

const formatAddress = (address) => {
  if (!address || typeof address !== "object") return "Not provided";
  return (
    [
      address.address_line1 || address.line1,
      address.address_line2 || address.line2,
      address.landmark,
      address.city,
      address.state,
      address.postal_code || address.pincode,
      address.country,
    ]
      .filter(Boolean)
      .join(", ") || "Not provided"
  );
};

// API order -> the shape this page shows
const toViewOrder = (order) => {
  const shipment = (order.shipments || [])[0] || null;
  const payment =
    (order.payments || []).find((item) => item.payment_status === "captured") ||
    (order.payments || [])[0] ||
    null;

  return {
    id: order.id,
    number: order.order_number || order.id.slice(0, 8).toUpperCase(),
    customer: order.customer?.name || "Customer",
    email: order.customer?.email || "",
    phone: order.customer?.phone || order.shipping_address?.phone || "",
    date: order.placed_at || order.created_at,
    items: (order.order_items || []).map((item) => ({
      id: item.id,
      name: item.product_name,
      sku: item.product_sku,
      material: item.material_name,
      quantity: item.quantity,
      unitPaise: item.unit_price_paise,
      linePaise: item.line_total_paise,
    })),
    subtotal: order.subtotal_paise,
    tax: order.tax_paise,
    shipping: order.shipping_paise,
    discount: order.discount_paise,
    total: order.total_paise,
    isCod: order.payment_method === "cod",
    paymentMethod:
      order.payment_method === "cod"
        ? "Cash on Delivery"
        : payment?.payment_method
          ? titleCase(payment.payment_method)
          : "—",
    rawPaymentStatus: order.payment_status,
    paymentStatus: PAYMENT_LABELS[order.payment_status] || titleCase(order.payment_status),
    rawStatus: order.status,
    status: STATUS_LABELS[order.status] || titleCase(order.status),
    address: formatAddress(order.shipping_address),
    notes: order.customer_notes || "",
    cancellationReason: order.cancellation_reason || "",
    shipment,
    trackingNumber: shipment?.tracking_number || shipment?.awb_number || "",
    history: [...(order.order_status_history || [])].sort(
      (a, b) => new Date(a.created_at) - new Date(b.created_at)
    ),
  };
};

const emptyAction = {
  status: "",
  note: "",
  cancellationReason: "",
  courierProvider: "shadowfax",
  trackingNumber: "",
  awbNumber: "",
  estimatedDeliveryAt: "",
};

function SellerOrders() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [paymentFilter, setPaymentFilter] = useState("All");
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [action, setAction] = useState(emptyAction);
  const [actionError, setActionError] = useState("");
  const [saving, setSaving] = useState(false);
  const [shipmentStatus, setShipmentStatus] = useState("");

  const closeNotice = useCallback(() => setNotice(null), []);

  const loadOrders = useCallback(async () => {
    const list = await getSellerOrders();
    setOrders((list || []).map(toViewOrder));
  }, []);

  const loadPage = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      await loadOrders();
    } catch (error) {
      setLoadError(getApiErrorMessage(error, "Unable to load orders."));
    } finally {
      setLoading(false);
    }
  }, [loadOrders]);

  useEffect(() => {
    loadPage();
  }, [loadPage]);

  const stats = useMemo(
    () => ({
      total: orders.length,
      pending: orders.filter((o) => o.rawStatus === "pending").length,
      processing: orders.filter((o) => ["confirmed", "processing"].includes(o.rawStatus)).length,
      shipped: orders.filter((o) => o.rawStatus === "shipped").length,
      completed: orders.filter((o) => o.rawStatus === "delivered").length,
    }),
    [orders]
  );

  const filteredOrders = useMemo(() => {
    const search = searchTerm.trim().toLowerCase();

    return orders.filter((order) => {
      const matchesSearch =
        !search ||
        order.number.toLowerCase().includes(search) ||
        order.customer.toLowerCase().includes(search) ||
        order.email.toLowerCase().includes(search) ||
        order.items.some((item) => (item.name || "").toLowerCase().includes(search)) ||
        order.trackingNumber.toLowerCase().includes(search);

      const matchesStatus = statusFilter === "All" || order.rawStatus === statusFilter;

      const matchesPayment = paymentFilter === "All" || order.rawPaymentStatus === paymentFilter;

      return matchesSearch && matchesStatus && matchesPayment;
    });
  }, [orders, searchTerm, statusFilter, paymentFilter]);

  const formatCurrency = (paise) => formatRupees(paise, { decimals: true });

  const formatDate = (date) => formatDateTime(date);

  const getStatusClass = (status) => status.toLowerCase().replaceAll(" ", "-");

  const openOrder = (order) => {
    setSelectedOrder(order);
    setAction(emptyAction);
    setActionError("");
    setShipmentStatus(order.shipment?.shipment_status || "");
  };

  const applySavedOrder = (saved) => {
    const view = toViewOrder(saved);
    setOrders((current) => current.map((order) => (order.id === view.id ? view : order)));
    setSelectedOrder(view);
    setShipmentStatus(view.shipment?.shipment_status || "");
    return view;
  };

  const refreshSelected = async () => {
    if (!selectedOrder) return;
    try {
      applySavedOrder(await getSellerOrder(selectedOrder.id));
    } catch (error) {
      setNotice({ type: "error", text: getApiErrorMessage(error, "Unable to refresh the order.") });
    }
  };

  const updateAction = (field, value) => {
    setAction((current) => ({ ...current, [field]: value }));
  };

  const submitStatus = async (event) => {
    event.preventDefault();
    setActionError("");

    if (!action.status) {
      setActionError("Choose the new status.");
      return;
    }

    if (action.status === "confirmed" && selectedOrder.rawPaymentStatus !== "paid" && !selectedOrder.isCod) {
      setActionError("Only paid orders can be confirmed.");
      return;
    }

    if (action.status === "cancelled" && !action.cancellationReason.trim()) {
      setActionError("Give a reason for cancelling the order. The customer will see it.");
      return;
    }

    if (action.status === "shipped" && !action.trackingNumber.trim()) {
      setActionError("Enter the courier tracking number to mark the order shipped.");
      return;
    }

    if (
      action.status === "cancelled" &&
      !window.confirm(
        selectedOrder.rawPaymentStatus === "paid"
          ? "Cancel this paid order? Remember to refund the customer from the Razorpay dashboard."
          : "Cancel this order?"
      )
    ) {
      return;
    }

    const body = { status: action.status };
    if (action.note.trim()) body.note = action.note.trim();
    if (action.status === "cancelled") body.cancellationReason = action.cancellationReason.trim();
    if (action.status === "shipped") {
      body.shipment = {
        courierProvider: action.courierProvider,
        trackingNumber: action.trackingNumber.trim(),
        awbNumber: action.awbNumber.trim() || undefined,
        estimatedDeliveryAt: action.estimatedDeliveryAt
          ? new Date(`${action.estimatedDeliveryAt}T18:00:00`).toISOString()
          : undefined,
      };
    }

    setSaving(true);
    try {
      const view = applySavedOrder(await saveOrderStatus(selectedOrder.id, body));
      setAction(emptyAction);
      setNotice({ type: "success", text: `Order ${view.number} marked ${view.status.toLowerCase()}.` });
    } catch (error) {
      setActionError(getApiErrorMessage(error, "Unable to update the order."));
    } finally {
      setSaving(false);
    }
  };

  const saveShipmentStatus = async () => {
    if (!shipmentStatus || shipmentStatus === selectedOrder.shipment?.shipment_status) return;

    setSaving(true);
    try {
      applySavedOrder(await updateOrderShipment(selectedOrder.id, { shipmentStatus }));
      setNotice({ type: "success", text: "Shipment status saved." });
    } catch (error) {
      setNotice({ type: "error", text: getApiErrorMessage(error, "Unable to save the shipment status.") });
    } finally {
      setSaving(false);
    }
  };

  const getTimelineSteps = (rawStatus) => {
    const currentIndex = TIMELINE.indexOf(rawStatus);

    return TIMELINE.map((step, index) => ({
      key: step,
      label: STATUS_LABELS[step],
      completed: index <= currentIndex,
      current: index === currentIndex,
    }));
  };

  const historyFor = (order, status) =>
    order.history.filter((entry) => entry.new_status === status).pop();

  const copyTrackingNumber = async (trackingNumber) => {
    if (!trackingNumber) return;

    try {
      await navigator.clipboard.writeText(trackingNumber);
      setNotice({ type: "success", text: "Tracking number copied." });
    } catch {
      setNotice({ type: "error", text: "Unable to copy the tracking number." });
    }
  };

  const getTrackingStatus = (order) => {
    if (order.rawStatus === "delivered") return "Delivered";
    if (order.shipment?.shipment_status) return titleCase(order.shipment.shipment_status);
    return "Not Shipped";
  };

  const courierName = (order) =>
    order.shipment?.courier_provider === "shadowfax" ? "Shadowfax" : order.shipment ? "Other Courier" : "Shadowfax";

  if (loading) {
    return (
      <div className="seller-orders-page">
        <SellerLoading label="Loading orders..." />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="seller-orders-page">
        <SellerError message={loadError} onRetry={loadPage} />
      </div>
    );
  }

  const nextStatuses = selectedOrder ? NEXT_STATUSES[selectedOrder.rawStatus] || [] : [];

  return (
    <div className="seller-orders-page">
      <SellerNotice notice={notice} onClose={closeNotice} />

      {/* PAGE HEADER */}
      <div className="seller-orders-header">
        <div>
          <span className="orders-eyebrow">SALES MANAGEMENT</span>
          <h1>Order Management</h1>
          <p>
            Manage customer orders, shipments and delivery progress.
          </p>
        </div>

        <button className="orders-refresh-btn" onClick={loadPage}>
          <RefreshCw size={16} />
          Refresh
        </button>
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
            <span>Confirmed / Processing</span>
            <h2>{stats.processing}</h2>
          </div>
        </div>

        <div className="orders-stat-card">
          <div className="orders-stat-icon cyan">
            <Truck size={21} />
          </div>
          <div>
            <span>Shipped</span>
            <h2>{stats.shipped}</h2>
          </div>
        </div>

        <div className="orders-stat-card">
          <div className="orders-stat-icon green">
            <PackageCheck size={21} />
          </div>
          <div>
            <span>Delivered</span>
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
              placeholder="Search order number, customer, product or tracking..."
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
              {Object.entries(STATUS_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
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
              {Object.entries(PAYMENT_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* ORDERS TABLE */}
        <div className="orders-table-wrapper">
          <table className="orders-table">
            <thead>
              <tr>
                <th>Order No.</th>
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
                    <strong className="orders-id">{order.number}</strong>
                  </td>

                  <td>
                    <div className="orders-customer">
                      <strong>{order.customer}</strong>
                      <span>{order.email || order.phone}</span>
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
                      {order.items.reduce((total, item) => total + item.quantity, 0)}{" "}
                      item(s)
                    </span>
                  </td>

                  <td>
                    <strong className="orders-amount">
                      {formatCurrency(order.total)}
                    </strong>
                  </td>

                  <td>
                    <span className={`orders-payment ${getStatusClass(order.paymentStatus)}`}>
                      {order.paymentStatus}
                    </span>
                  </td>

                  <td>
                    <span className={`orders-status ${getStatusClass(order.status)}`}>
                      {order.status}
                    </span>
                  </td>

                  <td>
                    <button
                      className="orders-view-btn"
                      title="View order details"
                      onClick={() => openOrder(order)}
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
                      <p>
                        {orders.length
                          ? "Try changing your search or filters."
                          : "Orders placed in the shop will appear here."}
                      </p>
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
          onClick={() => !saving && setSelectedOrder(null)}
        >
          <div
            className="orders-details-modal"
            onClick={(e) => e.stopPropagation()}
          >
            {/* MODAL HEADER */}
            <div className="orders-modal-header">
              <div>
                <span>ORDER DETAILS</span>
                <h2>{selectedOrder.number}</h2>
                <p>Placed on {formatDateTime(selectedOrder.date, true)}</p>
              </div>

              <button
                className="orders-modal-close"
                onClick={() => setSelectedOrder(null)}
                aria-label="Close order details"
                disabled={saving}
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
                  <span>{selectedOrder.email || "Not provided"}</span>
                </div>

                <div>
                  <Phone size={15} />
                  <span>{selectedOrder.phone || "Not provided"}</span>
                </div>

                <div>
                  <MapPin size={15} />
                  <span>{selectedOrder.address}</span>
                </div>

                {selectedOrder.notes && (
                  <div>
                    <ClipboardList size={15} />
                    <span>Customer note: {selectedOrder.notes}</span>
                  </div>
                )}
              </div>

              {/* PRODUCTS */}
              <div className="orders-section-title">
                <Package size={17} />
                Ordered Products
              </div>

              <div className="orders-product-list">
                {selectedOrder.items.map((item) => (
                  <div className="orders-product-row" key={item.id}>
                    <div className="orders-product-icon">
                      <Package size={20} />
                    </div>

                    <div className="orders-product-info">
                      <strong>{item.name}</strong>
                      <span>
                        {[item.sku, item.material].filter(Boolean).join(" · ")}
                        {item.sku || item.material ? " · " : ""}
                        Qty: {item.quantity} × {formatCurrency(item.unitPaise)}
                      </span>
                    </div>

                    <strong className="orders-product-price">
                      {formatCurrency(item.linePaise)}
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

                {Number(selectedOrder.tax) > 0 && (
                  <div>
                    <span>Tax</span>
                    <strong>{formatCurrency(selectedOrder.tax)}</strong>
                  </div>
                )}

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
                  <strong>{selectedOrder.paymentStatus}</strong>
                </div>
              </div>

              {/* SHIPMENT TRACKING */}
              <div className="orders-section-title">
                <Truck size={17} />
                Shipment Tracking
              </div>

              <div className="shadowfax-tracking-card">
                <div className="shadowfax-tracking-header">
                  <div className="shadowfax-courier-brand">
                    <div className="shadowfax-logo-icon">
                      <Truck size={19} />
                    </div>
                    <div>
                      <span>COURIER PARTNER</span>
                      <strong>{courierName(selectedOrder)}</strong>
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
                    <span>TRACKING NUMBER</span>
                    <strong>
                      {selectedOrder.trackingNumber || "Not assigned yet"}
                    </strong>
                  </div>

                  {selectedOrder.trackingNumber && (
                    <button
                      type="button"
                      title="Copy tracking number"
                      onClick={() => copyTrackingNumber(selectedOrder.trackingNumber)}
                    >
                      <Copy size={15} />
                    </button>
                  )}
                </div>

                {selectedOrder.shipment ? (
                  <>
                    <div className="shadowfax-tracking-history">
                      {selectedOrder.shipment.awb_number && (
                        <p className="shadowfax-no-tracking">
                          AWB: {selectedOrder.shipment.awb_number}
                        </p>
                      )}
                      {selectedOrder.shipment.shipped_at && (
                        <p className="shadowfax-no-tracking">
                          Shipped on {formatDateTime(selectedOrder.shipment.shipped_at, true)}
                        </p>
                      )}
                      {selectedOrder.shipment.estimated_delivery_at && (
                        <p className="shadowfax-no-tracking">
                          Expected by {formatDate(selectedOrder.shipment.estimated_delivery_at)}
                        </p>
                      )}
                      {selectedOrder.shipment.delivered_at && (
                        <p className="shadowfax-no-tracking">
                          Delivered on {formatDateTime(selectedOrder.shipment.delivered_at, true)}
                        </p>
                      )}
                    </div>

                    {selectedOrder.rawStatus === "shipped" && (
                      <div className="orders-update-status">
                        <div>
                          <label htmlFor="shipment-status">Shipment Progress</label>
                          <small>Update this from the courier&apos;s tracking page.</small>
                        </div>
                        <div className="orders-inline-actions">
                          <select
                            id="shipment-status"
                            value={shipmentStatus}
                            onChange={(e) => setShipmentStatus(e.target.value)}
                            disabled={saving}
                          >
                            {SHIPMENT_STATUSES.map((status) => (
                              <option key={status} value={status}>
                                {titleCase(status)}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            className="orders-action-btn"
                            onClick={saveShipmentStatus}
                            disabled={saving || shipmentStatus === selectedOrder.shipment.shipment_status}
                          >
                            Save
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="shadowfax-no-shipment">
                    <Package size={22} />
                    <strong>Shipment not created yet</strong>
                    <p>
                      Add the courier tracking number when you mark the order
                      as shipped.
                    </p>
                  </div>
                )}
              </div>

              {/* ORDER TIMELINE */}
              <div className="orders-section-title">
                <ClipboardList size={17} />
                Order Progress
              </div>

              {selectedOrder.rawStatus === "cancelled" ? (
                <div className="orders-cancelled-notice">
                  <XCircle size={19} />
                  This order has been cancelled.
                  {selectedOrder.cancellationReason && ` Reason: ${selectedOrder.cancellationReason}`}
                </div>
              ) : (
                <div className="orders-timeline">
                  {getTimelineSteps(selectedOrder.rawStatus).map((step, index, steps) => {
                    const entry = historyFor(selectedOrder, step.key);
                    return (
                      <div
                        className={`orders-timeline-step ${step.completed ? "completed" : ""} ${
                          step.current ? "current" : ""
                        }`}
                        key={step.key}
                      >
                        <div className="orders-timeline-marker">
                          {step.completed ? <CheckCircle2 size={17} /> : <span>{index + 1}</span>}
                        </div>

                        <div className="orders-timeline-label">
                          <strong>{step.label}</strong>
                          {step.current && <small>Current status</small>}
                          {entry && <small>{formatDateTime(entry.created_at, true)}</small>}
                        </div>

                        {index < steps.length - 1 && <div className="orders-timeline-line" />}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* UPDATE ORDER STATUS */}
              {nextStatuses.length > 0 ? (
                <form className="orders-status-form" onSubmit={submitStatus}>
                  <div className="orders-update-status">
                    <div>
                      <label htmlFor="update-order-status">Update Order Status</label>
                      <small>
                        {selectedOrder.rawStatus === "pending" && selectedOrder.rawPaymentStatus !== "paid" && !selectedOrder.isCod
                          ? "This order is not paid yet, so it can only be cancelled."
                          : selectedOrder.isCod && selectedOrder.rawPaymentStatus !== "paid"
                            ? "Cash on Delivery: collect payment at delivery. It is marked paid when you mark the order delivered."
                            : "Orders move one step at a time."}
                      </small>
                    </div>

                    <select
                      id="update-order-status"
                      value={action.status}
                      disabled={saving}
                      onChange={(e) => updateAction("status", e.target.value)}
                    >
                      <option value="">Choose next step</option>
                      {nextStatuses.map((status) => (
                        <option
                          key={status}
                          value={status}
                          disabled={status === "confirmed" && selectedOrder.rawPaymentStatus !== "paid" && !selectedOrder.isCod}
                        >
                          {STATUS_LABELS[status]}
                        </option>
                      ))}
                    </select>
                  </div>

                  {action.status === "shipped" && (
                    <div className="orders-action-fields">
                      <label>
                        Courier
                        <select
                          value={action.courierProvider}
                          onChange={(e) => updateAction("courierProvider", e.target.value)}
                        >
                          <option value="shadowfax">Shadowfax</option>
                          <option value="other">Other courier</option>
                        </select>
                      </label>
                      <label>
                        Tracking Number *
                        <input
                          value={action.trackingNumber}
                          maxLength={100}
                          onChange={(e) => updateAction("trackingNumber", e.target.value)}
                          placeholder="Courier tracking number"
                        />
                      </label>
                      <label>
                        AWB Number
                        <input
                          value={action.awbNumber}
                          maxLength={100}
                          onChange={(e) => updateAction("awbNumber", e.target.value)}
                          placeholder="Optional"
                        />
                      </label>
                      <label>
                        Expected Delivery
                        <input
                          type="date"
                          min={toDateInput(new Date())}
                          value={action.estimatedDeliveryAt}
                          onChange={(e) => updateAction("estimatedDeliveryAt", e.target.value)}
                        />
                      </label>
                    </div>
                  )}

                  {action.status === "cancelled" && (
                    <div className="orders-action-fields">
                      <label className="full">
                        Cancellation Reason * (shown to the customer)
                        <textarea
                          rows={2}
                          maxLength={500}
                          value={action.cancellationReason}
                          onChange={(e) => updateAction("cancellationReason", e.target.value)}
                          placeholder="e.g. Item out of stock"
                        />
                      </label>
                    </div>
                  )}

                  {action.status && action.status !== "cancelled" && (
                    <div className="orders-action-fields">
                      <label className="full">
                        Note (optional)
                        <input
                          value={action.note}
                          maxLength={500}
                          onChange={(e) => updateAction("note", e.target.value)}
                          placeholder="Internal note for the order history"
                        />
                      </label>
                    </div>
                  )}

                  {actionError && <p className="orders-action-error">{actionError}</p>}

                  {action.status && (
                    <button type="submit" className="orders-action-btn primary" disabled={saving}>
                      {saving && <Loader2 size={15} className="seller-spin" />}
                      {saving ? "Saving..." : `Mark as ${STATUS_LABELS[action.status]}`}
                    </button>
                  )}
                </form>
              ) : (
                selectedOrder.rawStatus === "delivered" && (
                  <div className="orders-completed-notice">
                    <CheckCircle2 size={17} />
                    <span>This order has been delivered.</span>
                  </div>
                )
              )}
            </div>

            <div className="orders-modal-footer">
              <button
                className="orders-modal-done"
                onClick={refreshSelected}
                disabled={saving}
                type="button"
              >
                <RefreshCw size={15} />
                Refresh
              </button>
              <button
                className="orders-modal-done"
                onClick={() => setSelectedOrder(null)}
                disabled={saving}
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
