import { useMemo, useRef, useState } from "react";
import {
  Plus,
  Search,
  Filter,
  TicketPercent,
  Tag,
  CheckCircle2,
  Clock3,
  XCircle,
  Pencil,
  Trash2,
  Eye,
  X,
  Copy,
  CalendarDays,
  Percent,
  IndianRupee,
  AlertCircle,
  ToggleLeft,
  ToggleRight,
} from "lucide-react";

import "../../styles/seller/seller-coupons.css";

const initialCoupons = [
  {
    id: "JPCPN001",
    code: "WELCOME10",
    discountType: "Percentage",
    discountValue: 10,
    minOrder: 500,
    maxDiscount: 200,
    usageLimit: 100,
    usedCount: 24,
    perCustomer: 1,
    startDate: "2026-11-01",
    expiryDate: "2026-12-31",
    status: "Active",
  },
  {
    id: "JPCPN002",
    code: "PRINT200",
    discountType: "Fixed",
    discountValue: 200,
    minOrder: 1500,
    maxDiscount: 200,
    usageLimit: 50,
    usedCount: 18,
    perCustomer: 1,
    startDate: "2026-11-01",
    expiryDate: "2026-12-15",
    status: "Active",
  },
  {
    id: "JPCPN003",
    code: "FESTIVE20",
    discountType: "Percentage",
    discountValue: 20,
    minOrder: 1000,
    maxDiscount: 500,
    usageLimit: 200,
    usedCount: 0,
    perCustomer: 2,
    startDate: "2026-12-10",
    expiryDate: "2026-12-31",
    status: "Scheduled",
  },
  {
    id: "JPCPN004",
    code: "OLDPRINT50",
    discountType: "Fixed",
    discountValue: 50,
    minOrder: 300,
    maxDiscount: 50,
    usageLimit: 100,
    usedCount: 100,
    perCustomer: 1,
    startDate: "2026-09-01",
    expiryDate: "2026-10-31",
    status: "Expired",
  },
];

const emptyForm = {
  code: "",
  discountType: "Percentage",
  discountValue: "",
  minOrder: "",
  maxDiscount: "",
  usageLimit: "",
  perCustomer: "1",
  startDate: "",
  expiryDate: "",
  status: "Active",
};

const formatDate = (date) => {
  if (!date) return "â€”";

  return new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const getCouponStatus = (coupon) => {
  if (coupon.status === "Inactive") return "Inactive";

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const start = coupon.startDate
    ? new Date(`${coupon.startDate}T00:00:00`)
    : null;

  const expiry = coupon.expiryDate
    ? new Date(`${coupon.expiryDate}T23:59:59`)
    : null;

  if (expiry && expiry < today) return "Expired";
  if (start && start > today) return "Scheduled";
  if (
    coupon.usageLimit > 0 &&
    coupon.usedCount >= coupon.usageLimit
  ) {
    return "Limit Reached";
  }

  return "Active";
};

export default function SellerCoupons() {
  const [coupons, setCoupons] = useState(initialCoupons);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [showModal, setShowModal] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState(null);
  const [selectedCoupon, setSelectedCoupon] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState("");
  const codeInputRef = useRef(null);

  const couponsWithStatus = useMemo(
    () =>
      coupons.map((coupon) => ({
        ...coupon,
        currentStatus: getCouponStatus(coupon),
      })),
    [coupons]
  );

  const stats = useMemo(
    () => ({
      total: coupons.length,
      active: couponsWithStatus.filter(
        (coupon) => coupon.currentStatus === "Active"
      ).length,
      expired: couponsWithStatus.filter(
        (coupon) => coupon.currentStatus === "Expired"
      ).length,
      scheduled: couponsWithStatus.filter(
        (coupon) => coupon.currentStatus === "Scheduled"
      ).length,
    }),
    [coupons, couponsWithStatus]
  );

  const filteredCoupons = useMemo(() => {
    return couponsWithStatus.filter((coupon) => {
      const matchesSearch =
        coupon.code.toLowerCase().includes(search.toLowerCase()) ||
        coupon.id.toLowerCase().includes(search.toLowerCase());

      const matchesStatus =
        statusFilter === "All" ||
        coupon.currentStatus === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [couponsWithStatus, search, statusFilter]);

  const openAddModal = () => {
    setEditingCoupon(null);
    setForm(emptyForm);
    setError("");
    setShowModal(true);
  };

  const openEditModal = (coupon) => {
    setEditingCoupon(coupon);

    setForm({
      code: coupon.code,
      discountType: coupon.discountType,
      discountValue: String(coupon.discountValue),
      minOrder: String(coupon.minOrder),
      maxDiscount: String(coupon.maxDiscount),
      usageLimit: String(coupon.usageLimit),
      perCustomer: String(coupon.perCustomer),
      startDate: coupon.startDate,
      expiryDate: coupon.expiryDate,
      status: coupon.status,
    });

    setError("");
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setEditingCoupon(null);
    setForm(emptyForm);
    setError("");
  };

  const updateField = (field, value) => {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  const handleSave = (event) => {
    event.preventDefault();

    const code = form.code.trim().toUpperCase();
    const discountValue = Number(form.discountValue);
    const minOrder = Number(form.minOrder || 0);
    const maxDiscount = Number(form.maxDiscount || 0);
    const usageLimit = Number(form.usageLimit || 0);
    const perCustomer = Number(form.perCustomer || 1);

    if (!code) {
      setError("Please enter a coupon code.");
      return;
    }

    if (!/^[A-Z0-9_-]+$/.test(code)) {
      setError(
        "Use only letters, numbers, hyphens and underscores in the coupon code."
      );
      return;
    }

    if (
      coupons.some(
        (coupon) =>
          coupon.code.toUpperCase() === code &&
          coupon.id !== editingCoupon?.id
      )
    ) {
      setError("This coupon code already exists.");
      return;
    }

    if (!discountValue || discountValue <= 0) {
      setError("Enter a valid discount value.");
      return;
    }

    if (
      form.discountType === "Percentage" &&
      discountValue > 100
    ) {
      setError("Percentage discount cannot exceed 100%.");
      return;
    }

    if (
      form.discountType === "Fixed" &&
      maxDiscount > 0 &&
      maxDiscount < discountValue
    ) {
      setError("Maximum discount cannot be less than the fixed discount.");
      return;
    }

    if (
      minOrder < 0 ||
      maxDiscount < 0 ||
      usageLimit < 0 ||
      perCustomer < 1
    ) {
      setError("Please enter valid non-negative limits.");
      return;
    }

    if (!form.startDate || !form.expiryDate) {
      setError("Please select both start and expiry dates.");
      return;
    }

    if (form.expiryDate < form.startDate) {
      setError("Expiry date cannot be earlier than the start date.");
      return;
    }

    const couponData = {
      code,
      discountType: form.discountType,
      discountValue,
      minOrder,
      maxDiscount,
      usageLimit,
      perCustomer,
      startDate: form.startDate,
      expiryDate: form.expiryDate,
      status: form.status,
    };

    if (editingCoupon) {
      setCoupons((previous) =>
        previous.map((coupon) =>
          coupon.id === editingCoupon.id
            ? { ...coupon, ...couponData }
            : coupon
        )
      );
    } else {
      const nextNumber =
        Math.max(
          0,
          ...coupons.map(
            (coupon) =>
              Number(coupon.id.replace("JPCPN", "")) || 0
          )
        ) + 1;

      setCoupons((previous) => [
        ...previous,
        {
          id: `JPCPN${String(nextNumber).padStart(3, "0")}`,
          ...couponData,
          usedCount: 0,
        },
      ]);
    }

    closeModal();
  };

  const handleDelete = (coupon) => {
    const confirmed = window.confirm(
      `Delete coupon "${coupon.code}"?`
    );

    if (!confirmed) return;

    setCoupons((previous) =>
      previous.filter((item) => item.id !== coupon.id)
    );
  };

  const toggleStatus = (coupon) => {
    if (coupon.status === "Inactive") {
      setCoupons((previous) =>
        previous.map((item) =>
          item.id === coupon.id
            ? { ...item, status: "Active" }
            : item
        )
      );
    } else {
      setCoupons((previous) =>
        previous.map((item) =>
          item.id === coupon.id
            ? { ...item, status: "Inactive" }
            : item
        )
      );
    }
  };

  const copyCode = async (code) => {
    try {
      await navigator.clipboard.writeText(code);
      window.alert(`Coupon code ${code} copied!`);
    } catch {
      window.alert("Unable to copy coupon code.");
    }
  };

  const openDetails = (coupon) => {
    setSelectedCoupon(coupon);
    setShowDetails(true);
  };

  const closeDetails = () => {
    setShowDetails(false);
    setSelectedCoupon(null);
  };

  const discountLabel = (coupon) =>
    coupon.discountType === "Percentage"
      ? `${coupon.discountValue}% OFF`
      : `₹${Number(coupon.discountValue).toLocaleString("en-IN")} OFF`;

  return (
    <div className="seller-coupons-page">
      {/* Page heading */}
      <div className="seller-coupons-heading">
        <div>
          <span className="seller-page-eyebrow">
            STORE PROMOTIONS
          </span>
          <h1>Coupon Codes</h1>
          <p>
            Create discounts and manage promotional offers for your customers.
          </p>
        </div>

        <button
          className="coupon-add-btn"
          onClick={openAddModal}
        >
          <Plus size={19} />
          Create Coupon
        </button>
      </div>

      {/* Statistics */}
      <div className="coupon-stats-grid">
        <div className="coupon-stat-card">
          <div className="coupon-stat-icon purple">
            <TicketPercent size={21} />
          </div>
          <div>
            <span>Total Coupons</span>
            <h2>{stats.total}</h2>
          </div>
        </div>

        <div className="coupon-stat-card">
          <div className="coupon-stat-icon green">
            <CheckCircle2 size={21} />
          </div>
          <div>
            <span>Active Coupons</span>
            <h2>{stats.active}</h2>
          </div>
        </div>

        <div className="coupon-stat-card">
          <div className="coupon-stat-icon orange">
            <XCircle size={21} />
          </div>
          <div>
            <span>Expired Coupons</span>
            <h2>{stats.expired}</h2>
          </div>
        </div>

        <div className="coupon-stat-card">
          <div className="coupon-stat-icon pink">
            <Clock3 size={21} />
          </div>
          <div>
            <span>Scheduled Coupons</span>
            <h2>{stats.scheduled}</h2>
          </div>
        </div>
      </div>

      {/* Coupon catalogue */}
      <section className="coupon-catalogue">
        <div className="coupon-catalogue-heading">
          <div>
            <h2>Coupon Catalogue</h2>
            <p>Track and manage all your promotional codes.</p>
          </div>

          <span className="coupon-total-label">
            {filteredCoupons.length} Coupons
          </span>
        </div>

        <div className="coupon-toolbar">
          <div className="coupon-search">
            <Search size={18} />
            <input
              type="text"
              placeholder="Search coupon code or ID..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          <div className="coupon-filter">
            <Filter size={17} />
            <select
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(event.target.value)
              }
            >
              <option value="All">All Status</option>
              <option value="Active">Active</option>
              <option value="Scheduled">Scheduled</option>
              <option value="Expired">Expired</option>
              <option value="Inactive">Inactive</option>
              <option value="Limit Reached">Limit Reached</option>
            </select>
          </div>
        </div>

        <div className="coupon-table-wrapper">
          {filteredCoupons.length === 0 ? (
            <div className="coupon-empty-state">
              <TicketPercent size={38} />
              <h3>No coupons found</h3>
              <p>Try another search or create a new coupon.</p>
            </div>
          ) : (
            <table className="seller-coupon-table">
              <thead>
                <tr>
                  <th>Coupon Code</th>
                  <th>Discount</th>
                  <th>Min. Order</th>
                  <th>Validity</th>
                  <th>Usage</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {filteredCoupons.map((coupon) => (
                  <tr key={coupon.id}>
                    <td>
                      <div className="coupon-code-cell">
                        <div className="coupon-code-icon">
                          <Tag size={17} />
                        </div>
                        <div>
                          <strong>{coupon.code}</strong>
                          <span>{coupon.id}</span>
                        </div>
                        <button
                          className="coupon-copy-btn"
                          title="Copy coupon code"
                          onClick={() => copyCode(coupon.code)}
                        >
                          <Copy size={14} />
                        </button>
                      </div>
                    </td>

                    <td>
                      <strong className="coupon-discount">
                        {discountLabel(coupon)}
                      </strong>
                    </td>

                    <td>
                      <span className="coupon-min-order">
                        ₹{Number(coupon.minOrder).toLocaleString("en-IN")}
                      </span>
                    </td>

                    <td>
                      <div className="coupon-validity">
                        <span>{formatDate(coupon.startDate)}</span>
                        <small>to {formatDate(coupon.expiryDate)}</small>
                      </div>
                    </td>

                    <td>
                      <div className="coupon-usage">
                        <strong>
                          {coupon.usedCount} /{" "}
                          {coupon.usageLimit || "âˆž"}
                        </strong>
                        <div className="coupon-usage-track">
                          <span
                            style={{
                              width: `${
                                coupon.usageLimit > 0
                                  ? Math.min(
                                      100,
                                      (coupon.usedCount /
                                        coupon.usageLimit) *
                                        100
                                    )
                                  : 0
                              }%`,
                            }}
                          />
                        </div>
                      </div>
                    </td>

                    <td>
                      <span
                        className={`coupon-status ${coupon.currentStatus
                          .toLowerCase()
                          .replace(/\s+/g, "-")}`}
                      >
                        {coupon.currentStatus}
                      </span>
                    </td>

                    <td>
                      <div className="coupon-action-buttons">
                        <button
                          title="View details"
                          onClick={() => openDetails(coupon)}
                        >
                          <Eye size={16} />
                        </button>

                        <button
                          title="Edit coupon"
                          onClick={() => openEditModal(coupon)}
                        >
                          <Pencil size={16} />
                        </button>

                        <button
                          title={
                            coupon.status === "Inactive"
                              ? "Activate coupon"
                              : "Deactivate coupon"
                          }
                          onClick={() => toggleStatus(coupon)}
                        >
                          {coupon.status === "Inactive" ? (
                            <ToggleLeft size={18} />
                          ) : (
                            <ToggleRight size={18} />
                          )}
                        </button>

                        <button
                          className="delete"
                          title="Delete coupon"
                          onClick={() => handleDelete(coupon)}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* Create / Edit Coupon Modal */}
      {showModal && (
        <div
          className="coupon-modal-overlay"
          onClick={closeModal}
        >
          <div
            className="coupon-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="coupon-modal-header">
              <div>
                <h2>
                  {editingCoupon ? "Edit Coupon" : "Create New Coupon"}
                </h2>
                <p>
                  Configure your promotional discount and usage rules.
                </p>
              </div>

              <button onClick={closeModal}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSave}>
              <div className="coupon-form-section">
                <h3>Basic Information</h3>

                <label>Coupon Code *</label>
                <input
                  ref={codeInputRef}
                  type="text"
                  placeholder="Example: WELCOME20"
                  value={form.code}
                  onChange={(event) =>
                    updateField(
                      "code",
                      event.target.value.toUpperCase()
                    )
                  }
                />

                <div className="coupon-form-grid">
                  <div>
                    <label>Discount Type *</label>
                    <select
                      value={form.discountType}
                      onChange={(event) =>
                        updateField(
                          "discountType",
                          event.target.value
                        )
                      }
                    >
                      <option value="Percentage">
                        Percentage (%)
                      </option>
                      <option value="Fixed">Fixed Amount (₹)</option>
                    </select>
                  </div>

                  <div>
                    <label>Discount Value *</label>
                    <div className="coupon-input-with-icon">
                      {form.discountType === "Percentage" ? (
                        <Percent size={16} />
                      ) : (
                        <IndianRupee size={16} />
                      )}
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="Enter value"
                        value={form.discountValue}
                        onChange={(event) =>
                          updateField(
                            "discountValue",
                            event.target.value
                          )
                        }
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="coupon-form-section">
                <h3>Discount Conditions</h3>

                <div className="coupon-form-grid">
                  <div>
                    <label>Minimum Order Value (₹)</label>
                    <input
                      type="number"
                      min="0"
                      placeholder="e.g. 500"
                      value={form.minOrder}
                      onChange={(event) =>
                        updateField("minOrder", event.target.value)
                      }
                    />
                  </div>

                  <div>
                    <label>Maximum Discount (₹)</label>
                    <input
                      type="number"
                      min="0"
                      placeholder="e.g. 300"
                      value={form.maxDiscount}
                      onChange={(event) =>
                        updateField("maxDiscount", event.target.value)
                      }
                    />
                  </div>
                </div>
              </div>

              <div className="coupon-form-section">
                <h3>Usage Limits</h3>

                <div className="coupon-form-grid">
                  <div>
                    <label>Total Usage Limit</label>
                    <input
                      type="number"
                      min="0"
                      placeholder="0 = Unlimited"
                      value={form.usageLimit}
                      onChange={(event) =>
                        updateField("usageLimit", event.target.value)
                      }
                    />
                  </div>

                  <div>
                    <label>Uses Per Customer</label>
                    <input
                      type="number"
                      min="1"
                      value={form.perCustomer}
                      onChange={(event) =>
                        updateField("perCustomer", event.target.value)
                      }
                    />
                  </div>
                </div>

                <span className="coupon-field-hint">
                  Set total usage to 0 for unlimited coupon usage.
                </span>
              </div>

              <div className="coupon-form-section">
                <h3>Validity Period</h3>

                <div className="coupon-form-grid">
                  <div>
                    <label>Start Date *</label>
                    <div className="coupon-input-with-icon">
                      <CalendarDays size={16} />
                      <input
                        type="date"
                        value={form.startDate}
                        onChange={(event) =>
                          updateField("startDate", event.target.value)
                        }
                      />
                    </div>
                  </div>

                  <div>
                    <label>Expiry Date *</label>
                    <div className="coupon-input-with-icon">
                      <CalendarDays size={16} />
                      <input
                        type="date"
                        min={form.startDate || undefined}
                        value={form.expiryDate}
                        onChange={(event) =>
                          updateField("expiryDate", event.target.value)
                        }
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="coupon-form-section">
                <h3>Coupon Status</h3>

                <select
                  value={form.status}
                  onChange={(event) =>
                    updateField("status", event.target.value)
                  }
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </div>

              {error && (
                <div className="coupon-form-error">
                  <AlertCircle size={16} />
                  {error}
                </div>
              )}

              <div className="coupon-modal-actions">
                <button
                  type="button"
                  className="coupon-cancel-btn"
                  onClick={closeModal}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="coupon-save-btn"
                >
                  {editingCoupon ? "Save Changes" : "Create Coupon"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Coupon Details */}
      {showDetails && selectedCoupon && (
        <div
          className="coupon-modal-overlay"
          onClick={closeDetails}
        >
          <div
            className="coupon-details-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="coupon-modal-header">
              <div>
                <h2>Coupon Details</h2>
                <p>Complete promotional code information.</p>
              </div>

              <button onClick={closeDetails}>
                <X size={20} />
              </button>
            </div>

            <div className="coupon-details-banner">
              <TicketPercent size={30} />
              <h3>{selectedCoupon.code}</h3>
              <strong>{discountLabel(selectedCoupon)}</strong>
              <button onClick={() => copyCode(selectedCoupon.code)}>
                <Copy size={14} />
                Copy Code
              </button>
            </div>

            {[
              ["Coupon ID", selectedCoupon.id],
              ["Minimum Order", `₹${selectedCoupon.minOrder}`],
              ["Maximum Discount", `₹${selectedCoupon.maxDiscount}`],
              ["Total Usage Limit", selectedCoupon.usageLimit || "Unlimited"],
              ["Used Count", selectedCoupon.usedCount],
              ["Per Customer", selectedCoupon.perCustomer],
              ["Start Date", formatDate(selectedCoupon.startDate)],
              ["Expiry Date", formatDate(selectedCoupon.expiryDate)],
              ["Status", getCouponStatus(selectedCoupon)],
            ].map(([label, value]) => (
              <div className="coupon-detail-row" key={label}>
                <span>{label}</span>
                <strong>{value}</strong>
              </div>
            ))}

            <button
              className="coupon-save-btn coupon-details-close"
              onClick={closeDetails}
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
