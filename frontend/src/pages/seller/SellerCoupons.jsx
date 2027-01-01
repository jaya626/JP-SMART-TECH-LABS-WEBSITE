import { useCallback, useEffect, useMemo, useState } from "react";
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
  Eye,
  X,
  Copy,
  CalendarDays,
  Percent,
  IndianRupee,
  AlertCircle,
  ToggleLeft,
  ToggleRight,
  Trash2,
  Loader2,
  Megaphone,
} from "lucide-react";

import "../../styles/seller/seller-coupons.css";
import { getAnnouncements, getCoupons, createCoupon, updateCoupon, deleteCoupon } from "../../services/sellerService";
import { getApiErrorMessage } from "../../services/api";
import { fromPaise, toDateInput, toPaise } from "../../utils/sellerFormat";
import { SellerError, SellerLoading, SellerNotice } from "../../components/seller/SellerState";
import AnnounceDialog from "../../components/seller/AnnounceDialog";
import { bannerAnnouncement, couponAnnouncement } from "../../utils/announcement";
import PromoBannerManager from "../../components/seller/PromoBannerManager";
import OfferPreview, { toOfferCoupon } from "../../components/seller/OfferPreview";

const emptyForm = {
  code: "",
  description: "",
  discountType: "Percentage",
  discountValue: "",
  minOrder: "",
  maxDiscount: "",
  usageLimit: "",
  perCustomer: "1",
  firstOrderOnly: false,
  startDate: "",
  expiryDate: "",
  status: "Active",
};

const STATE_LABELS = {
  active: "Active",
  scheduled: "Scheduled",
  expired: "Expired",
  inactive: "Inactive",
  exhausted: "Limit Reached",
};

const formatDate = (date) => {
  if (!date) return "No expiry";

  return new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

// API coupon -> the shape this page shows (rupees and whole percentages)
const toViewCoupon = (coupon) => {
  const percentage = coupon.discount_type === "percentage";

  return {
    id: coupon.id,
    code: coupon.code,
    description: coupon.description || "",
    discountType: percentage ? "Percentage" : "Fixed",
    discountValue: percentage ? coupon.discount_value / 100 : fromPaise(coupon.discount_value),
    minOrder: fromPaise(coupon.min_order_paise) || 0,
    maxDiscount: coupon.max_discount_paise ? fromPaise(coupon.max_discount_paise) : 0,
    usageLimit: coupon.max_uses || 0,
    usedCount: coupon.usage_count || 0,
    perCustomer: coupon.max_uses_per_user || 1,
    firstOrderOnly: Boolean(coupon.first_order_only),
    startDate: toDateInput(coupon.starts_at),
    expiryDate: toDateInput(coupon.expires_at),
    status: coupon.is_active ? "Active" : "Inactive",
    currentStatus: STATE_LABELS[coupon.state] || "Active",
  };
};

// Dates are whole days in the seller's time zone.
const startOfDay = (date) => new Date(`${date}T00:00:00`).toISOString();
const endOfDay = (date) => new Date(`${date}T23:59:59`).toISOString();

export default function SellerCoupons() {
  const [coupons, setCoupons] = useState([]);
  const [banners, setBanners] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [showModal, setShowModal] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState(null);
  const [selectedCoupon, setSelectedCoupon] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);

  // The coupon or offer being announced, and who already got what.
  const [announcing, setAnnouncing] = useState(null);
  const [announced, setAnnounced] = useState({ last: {}, audience: null });

  const closeNotice = useCallback(() => setNotice(null), []);
  const closeAnnounce = useCallback(() => setAnnouncing(null), []);

  // Extra information only: the page works without it.
  const loadAnnounced = useCallback(() => {
    getAnnouncements().then(setAnnounced).catch(() => {});
  }, []);

  useEffect(() => {
    loadAnnounced();
  }, [loadAnnounced]);

  const announceCoupon = (coupon) =>
    setAnnouncing({ kind: "coupon", id: coupon.id, name: coupon.code, ...couponAnnouncement(coupon) });

  const announceBanner = (banner) => {
    const coupon = coupons.find((item) => item.id === banner.couponId && item.currentStatus === "Active");
    setAnnouncing({
      kind: "banner",
      id: banner.id,
      name: banner.title || "this offer",
      ...bannerAnnouncement(banner, coupon),
    });
  };

  const loadCoupons = useCallback(async () => {
    const list = await getCoupons();
    setCoupons((list || []).map(toViewCoupon));
  }, []);

  const loadPage = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      await loadCoupons();
    } catch (loadFailure) {
      setLoadError(getApiErrorMessage(loadFailure, "Unable to load coupons."));
    } finally {
      setLoading(false);
    }
  }, [loadCoupons]);

  useEffect(() => {
    loadPage();
  }, [loadPage]);

  const couponsWithStatus = coupons;

  const stats = useMemo(
    () => ({
      total: coupons.length,
      active: coupons.filter((coupon) => coupon.currentStatus === "Active").length,
      expired: coupons.filter((coupon) => coupon.currentStatus === "Expired").length,
      scheduled: coupons.filter((coupon) => coupon.currentStatus === "Scheduled").length,
    }),
    [coupons]
  );

  const filteredCoupons = useMemo(() => {
    const term = search.trim().toLowerCase();

    return couponsWithStatus.filter((coupon) => {
      const matchesSearch =
        !term ||
        coupon.code.toLowerCase().includes(term) ||
        coupon.description.toLowerCase().includes(term);

      const matchesStatus =
        statusFilter === "All" ||
        coupon.currentStatus === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [couponsWithStatus, search, statusFilter]);

  const openAddModal = () => {
    setEditingCoupon(null);
    setForm({ ...emptyForm, startDate: toDateInput(new Date()) });
    setError("");
    setShowModal(true);
  };

  const openEditModal = (coupon) => {
    setEditingCoupon(coupon);

    setForm({
      code: coupon.code,
      description: coupon.description,
      discountType: coupon.discountType,
      discountValue: String(coupon.discountValue),
      minOrder: coupon.minOrder ? String(coupon.minOrder) : "",
      maxDiscount: coupon.maxDiscount ? String(coupon.maxDiscount) : "",
      usageLimit: coupon.usageLimit ? String(coupon.usageLimit) : "",
      perCustomer: String(coupon.perCustomer),
      firstOrderOnly: coupon.firstOrderOnly,
      startDate: coupon.startDate,
      expiryDate: coupon.expiryDate,
      status: coupon.status,
    });

    setError("");
    setShowModal(true);
  };

  const closeModal = () => {
    if (saving) return;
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

  const handleSave = async (event) => {
    event.preventDefault();

    const code = form.code.trim().toUpperCase();
    const discountValue = Number(form.discountValue);
    const minOrder = Number(form.minOrder || 0);
    const maxDiscount = Number(form.maxDiscount || 0);
    const usageLimit = Number(form.usageLimit || 0);
    const perCustomer = Number(form.perCustomer || 1);
    const percentage = form.discountType === "Percentage";

    if (!/^[A-Z0-9_-]{3,30}$/.test(code)) {
      setError("Coupon code must be 3 to 30 letters, numbers, hyphens or underscores.");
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

    if (!Number.isFinite(discountValue) || discountValue <= 0) {
      setError("Enter a valid discount value.");
      return;
    }

    if (percentage && discountValue > 100) {
      setError("Percentage discount cannot exceed 100%.");
      return;
    }

    if (
      ![minOrder, maxDiscount, usageLimit].every((value) => Number.isFinite(value) && value >= 0) ||
      !Number.isInteger(usageLimit) ||
      !Number.isInteger(perCustomer) ||
      perCustomer < 1 ||
      perCustomer > 100
    ) {
      setError("Please enter valid limits (uses per customer: 1 to 100).");
      return;
    }

    if (editingCoupon && usageLimit > 0 && usageLimit < editingCoupon.usedCount) {
      setError(`This coupon has already been used ${editingCoupon.usedCount} times.`);
      return;
    }

    if (!form.startDate) {
      setError("Please select a start date.");
      return;
    }

    if (form.expiryDate && form.expiryDate < form.startDate) {
      setError("Expiry date cannot be earlier than the start date.");
      return;
    }

    const body = {
      code,
      description: form.description.trim(),
      discountType: percentage ? "percentage" : "fixed",
      discountValue: percentage ? Math.round(discountValue * 100) : toPaise(discountValue),
      maxDiscountPaise: percentage && maxDiscount > 0 ? toPaise(maxDiscount) : null,
      minOrderPaise: toPaise(minOrder),
      maxUses: usageLimit > 0 ? usageLimit : null,
      maxUsesPerUser: perCustomer,
      // Sent only when it is on or was changed.
      ...(form.firstOrderOnly || editingCoupon?.firstOrderOnly
        ? { firstOrderOnly: form.firstOrderOnly }
        : {}),
      startsAt: startOfDay(form.startDate),
      expiresAt: form.expiryDate ? endOfDay(form.expiryDate) : null,
      isActive: form.status === "Active",
    };

    setSaving(true);
    setError("");

    try {
      if (editingCoupon) {
        await updateCoupon(editingCoupon.id, body);
      } else {
        await createCoupon(body);
      }
      setNotice({ type: "success", text: editingCoupon ? "Coupon updated." : `Coupon ${code} created.` });
      setSaving(false);
      setShowModal(false);
      setEditingCoupon(null);
      setForm(emptyForm);
      await loadCoupons();
    } catch (saveError) {
      setError(getApiErrorMessage(saveError, "Unable to save the coupon."));
    } finally {
      setSaving(false);
    }
  };

  // Used coupons are switched off rather than deleted (orders keep a record).
  const toggleStatus = async (coupon) => {
    setBusyId(coupon.id);
    try {
      await updateCoupon(coupon.id, { isActive: coupon.status === "Inactive" });
      setNotice({
        type: "success",
        text: coupon.status === "Inactive" ? `${coupon.code} activated.` : `${coupon.code} deactivated.`,
      });
      await loadCoupons();
    } catch (toggleError) {
      setNotice({ type: "error", text: getApiErrorMessage(toggleError, "Unable to change the coupon.") });
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (coupon) => {
    if (coupon.usedCount > 0) {
      setNotice({
        type: "error",
        text: `${coupon.code} has been used on an order, so it cannot be deleted. Deactivate it instead.`,
      });
      return;
    }

    if (!window.confirm(`Delete the coupon ${coupon.code}? Any offer banner showing it will lose its code. This cannot be undone.`)) {
      return;
    }

    setBusyId(coupon.id);
    try {
      await deleteCoupon(coupon.id);
      setNotice({ type: "success", text: `${coupon.code} deleted.` });
      await loadCoupons();
    } catch (deleteError) {
      setNotice({ type: "error", text: getApiErrorMessage(deleteError, "Unable to delete the coupon.") });
    } finally {
      setBusyId(null);
    }
  };

  const copyCode = async (code) => {
    try {
      await navigator.clipboard.writeText(code);
      setNotice({ type: "success", text: `Coupon code ${code} copied.` });
    } catch {
      setNotice({ type: "error", text: "Unable to copy the coupon code." });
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

  // The home page offer this coupon is on, for the form's preview.
  const linkedBanner = editingCoupon && banners.find((banner) => banner.couponId === editingCoupon.id);

  const discountLabel = (coupon) =>
    coupon.discountType === "Percentage"
      ? `${coupon.discountValue}% OFF`
      : `₹${Number(coupon.discountValue).toLocaleString("en-IN")} OFF`;

  if (loading) {
    return (
      <div className="seller-coupons-page">
        <SellerLoading label="Loading coupons..." />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="seller-coupons-page">
        <SellerError message={loadError} onRetry={loadPage} />
      </div>
    );
  }

  return (
    <div className="seller-coupons-page">
      <SellerNotice notice={notice} onClose={closeNotice} />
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
              placeholder="Search code or description..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          <div className="coupon-filter">
            <Filter size={17} />
            <select
              aria-label="Filter by status"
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
                  <tr key={coupon.id} className={busyId === coupon.id ? "seller-busy" : ""}>
                    <td>
                      <div className="coupon-code-cell">
                        <div className="coupon-code-icon">
                          <Tag size={17} />
                        </div>
                        <div>
                          <strong>{coupon.code}</strong>
                          <span>{coupon.description || `${coupon.perCustomer} use(s) per customer`}</span>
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

                    <td data-label="Discount">
                      <strong className="coupon-discount">
                        {discountLabel(coupon)}
                      </strong>
                    </td>

                    <td data-label="Min. order">
                      <span className="coupon-min-order">
                        ₹{Number(coupon.minOrder).toLocaleString("en-IN")}
                      </span>
                    </td>

                    <td data-label="Validity">
                      <div className="coupon-validity">
                        <span>{formatDate(coupon.startDate)}</span>
                        <small>to {formatDate(coupon.expiryDate)}</small>
                      </div>
                    </td>

                    <td data-label="Usage">
                      <div className="coupon-usage">
                        <strong>
                          {coupon.usedCount} /{" "}
                          {coupon.usageLimit || "∞"}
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

                    <td data-label="Status">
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
                          title={
                            coupon.currentStatus === "Active"
                              ? "Announce to customers"
                              : "Only an active coupon can be announced"
                          }
                          aria-label={`Announce ${coupon.code} to customers`}
                          disabled={coupon.currentStatus !== "Active"}
                          onClick={() => announceCoupon(coupon)}
                        >
                          <Megaphone size={16} />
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
                          aria-label={`Delete ${coupon.code}`}
                          disabled={busyId === coupon.id}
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

      {/* Home page offer slides (images + optional coupon code) */}
      <PromoBannerManager coupons={coupons} onBanners={setBanners} onAnnounce={announceBanner} />

      {announcing && (
        <AnnounceDialog
          target={announcing}
          last={announced.last[announcing.id]}
          audience={announced.audience}
          onClose={closeAnnounce}
          onSent={(text, type) => {
            setAnnouncing(null);
            setNotice({ type, text });
            window.scrollTo({ top: 0, behavior: "smooth" });
            loadAnnounced();
          }}
        />
      )}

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
                  type="text"
                  maxLength={30}
                  placeholder="Example: WELCOME20"
                  value={form.code}
                  onChange={(event) =>
                    updateField(
                      "code",
                      event.target.value.toUpperCase()
                    )
                  }
                />

                <label>Description</label>
                <input
                  type="text"
                  maxLength={300}
                  placeholder="Example: 20% off for first-time customers"
                  value={form.description}
                  onChange={(event) =>
                    updateField("description", event.target.value)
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
                      disabled={form.discountType === "Fixed"}
                      placeholder={form.discountType === "Fixed" ? "Not needed for fixed" : "e.g. 300 (blank = no cap)"}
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

                <label className="coupon-check">
                  <input
                    type="checkbox"
                    checked={form.firstOrderOnly}
                    onChange={(event) => updateField("firstOrderOnly", event.target.checked)}
                  />
                  First order only: refuse customers who have ordered before
                </label>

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
                    <label>Expiry Date (blank = no expiry)</label>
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

              <div>
                <OfferPreview
                  banner={{
                    title: linkedBanner ? linkedBanner.title : "",
                    subtitle: linkedBanner ? linkedBanner.subtitle : form.description.trim(),
                    buttonLabel: linkedBanner?.buttonLabel,
                    linkUrl: linkedBanner?.linkUrl,
                    imageUrl: linkedBanner?.imageUrl,
                    coupon: toOfferCoupon(form),
                  }}
                  media={linkedBanner ? undefined : <div className="offer-preview-empty">Your banner picture</div>}
                >
                  <p className="banner-public-note">
                    {linkedBanner
                      ? "This is how the offer will look on the home page after you save."
                      : "To show this coupon on the home page, save it, then choose it in an offer banner under “Home page offers”."}
                    {form.status === "Inactive" && " While the coupon is inactive, shoppers do not see its code."}
                  </p>
                </OfferPreview>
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
                  disabled={saving}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="coupon-save-btn"
                  disabled={saving}
                >
                  {saving && <Loader2 size={15} className="seller-spin" />}
                  {saving ? "Saving..." : editingCoupon ? "Save Changes" : "Create Coupon"}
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
              ["Description", selectedCoupon.description || "—"],
              ["Minimum Order", `₹${selectedCoupon.minOrder}`],
              ["Maximum Discount", selectedCoupon.maxDiscount ? `₹${selectedCoupon.maxDiscount}` : "No cap"],
              ["Total Usage Limit", selectedCoupon.usageLimit || "Unlimited"],
              ["Used Count", selectedCoupon.usedCount],
              ["Per Customer", selectedCoupon.perCustomer],
              ["Start Date", formatDate(selectedCoupon.startDate)],
              ["Expiry Date", formatDate(selectedCoupon.expiryDate)],
              ["Status", selectedCoupon.currentStatus],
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
