import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CreditCard,
  Layers,
  MapPin,
  Plus,
  Search,
  Pencil,
  Trash2,
  X,
  Save,
  CheckCircle,
  AlertCircle,
  ToggleLeft,
  ToggleRight,
  Truck,
  Package,
  Calculator,
} from "lucide-react";

import "../../styles/seller/seller-store-management.css";
import {
  getStoreSettings,
  saveStoreSetting,
  getDeliveryZones,
  createDeliveryZone,
  updateDeliveryZone,
  deleteDeliveryZone,
} from "../../services/sellerService";
import { getApiErrorMessage } from "../../services/api";
import { SellerError, SellerLoading } from "../../components/seller/SellerState";
import CustomPrintPricing from "../../components/seller/CustomPrintPricing";
import { DEFAULT_PRICING } from "../../services/customPrintService";

const ZONE_TYPES = [
  { value: "pincode", label: "PIN Code" },
  { value: "pincode_prefix", label: "PIN Prefix" },
  { value: "city", label: "City" },
  { value: "state", label: "State" },
];

const zoneTypeLabel = (value) => ZONE_TYPES.find((type) => type.value === value)?.label || value;

const emptyFilament = {
  name: "PLA",
  color: "",
  colorCode: "#FFFFFF",
  price: "",
  minQty: 1,
  minPrice: "",
  diameter: "1.75",
  enabled: true,
};

const emptyLocation = {
  type: "pincode",
  value: "",
  area: "",
  charge: 50,
  freeAbove: "",
  days: 3,
  cod: true,
  enabled: true,
};

// Settings filament (paise) <-> page filament (rupees)
const toViewFilament = (item) => ({
  id: item.id,
  name: item.name,
  color: item.color,
  colorCode: item.colorCode || "#FFFFFF",
  diameter: item.diameter || "1.75",
  price: Number(item.pricePaise || 0) / 100,
  minPrice: Number(item.minPricePaise || 0) / 100,
  minQty: item.minQty ?? 1,
  enabled: item.enabled !== false,
});

const toSavedFilament = (item) => ({
  id: typeof item.id === "string" ? item.id : undefined,
  name: item.name,
  color: item.color,
  colorCode: item.colorCode,
  diameter: String(item.diameter),
  pricePaise: Math.round(Number(item.price) * 100),
  minPricePaise: Math.round(Number(item.minPrice || 0) * 100),
  minQty: Number(item.minQty),
  enabled: item.enabled,
});

const toViewLocation = (zone) => ({
  id: zone.id,
  type: zone.match_type,
  value: zone.match_value,
  area: zone.name,
  charge: Number(zone.charge_paise || 0) / 100,
  freeAbove: zone.free_above_paise ? Number(zone.free_above_paise) / 100 : "",
  minDays: zone.min_days,
  days: zone.max_days,
  cod: Boolean(zone.cod_available),
  enabled: zone.is_active,
});

export default function SellerStoreManagement() {
  const [activeTab, setActiveTab] = useState("payments");
  const [payments, setPayments] = useState([]);
  // Largest Cash on Delivery order in rupees, as typed ("" = no limit).
  const [codMax, setCodMax] = useState("");
  const [savedCodMax, setSavedCodMax] = useState(null);
  const [filaments, setFilaments] = useState([]);
  const [locations, setLocations] = useState([]);
  // Shipping charge in rupees, as typed (saved in paise).
  const [shipping, setShipping] = useState({ charge: "0", freeAbove: "" });
  const [printPricing, setPrintPricing] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState(null);

  const [filamentModal, setFilamentModal] = useState(false);
  const [locationModal, setLocationModal] = useState(false);
  const [editingFilament, setEditingFilament] = useState(null);
  const [editingLocation, setEditingLocation] = useState(null);
  const [filamentForm, setFilamentForm] = useState(emptyFilament);
  const [locationForm, setLocationForm] = useState(emptyLocation);

  const loadPage = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const [settings, zones] = await Promise.all([getStoreSettings(), getDeliveryZones()]);
      setPayments(settings.payment_methods?.methods || []);
      setSavedCodMax(settings.payment_methods?.codMaxPaise || null);
      setCodMax(settings.payment_methods?.codMaxPaise ? String(settings.payment_methods.codMaxPaise / 100) : "");
      setShipping({
        charge: String(Number(settings.shipping?.chargePaise || 0) / 100),
        freeAbove: settings.shipping?.freeAbovePaise ? String(Number(settings.shipping.freeAbovePaise) / 100) : "",
      });
      setFilaments((settings.filaments?.items || []).map(toViewFilament));
      setPrintPricing(settings.custom_print_pricing || null);
      setLocations((zones || []).map(toViewLocation));
    } catch (error) {
      setLoadError(getApiErrorMessage(error, "Unable to load store settings."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPage();
  }, [loadPage]);

  const showNotice = (message, type = "success") => {
    setNotice({ text: message, type });
    window.setTimeout(() => setNotice(null), type === "error" ? 6000 : 3000);
  };

  const showError = (error, fallback) => showNotice(getApiErrorMessage(error, fallback), "error");

  const filteredFilaments = useMemo(() => {
    const term = search.toLowerCase();
    return filaments.filter((item) =>
      `${item.name} ${item.color}`.toLowerCase().includes(term)
    );
  }, [filaments, search]);

  const filteredLocations = useMemo(() => {
    const term = search.toLowerCase();
    return locations.filter((item) =>
      `${zoneTypeLabel(item.type)} ${item.value} ${item.area}`.toLowerCase().includes(term)
    );
  }, [locations, search]);

  // ---------- payment methods

  const togglePayment = async (id) => {
    const next = payments.map((item) =>
      item.id === id ? { ...item, enabled: !item.enabled } : item
    );

    if (!next.some((item) => item.enabled)) {
      showNotice("Keep at least one payment method switched on.", "error");
      return;
    }

    setSaving(true);
    try {
      const saved = await saveStoreSetting("payment_methods", {
        methods: next.map(({ id: methodId, enabled }) => ({ id: methodId, enabled })),
        codMaxPaise: savedCodMax || 0,
      });
      setPayments(saved.methods || next);
      showNotice("Payment method setting updated.");
    } catch (error) {
      showError(error, "Unable to update the payment methods.");
    } finally {
      setSaving(false);
    }
  };

  const saveCodMax = async (event) => {
    event.preventDefault();
    const rupees = Number(codMax || 0);

    if (!Number.isFinite(rupees) || rupees < 0 || rupees > 100000) {
      showNotice("Enter an amount between ₹0 and ₹1,00,000.", "error");
      return;
    }

    setSaving(true);
    try {
      const saved = await saveStoreSetting("payment_methods", {
        methods: payments.map(({ id, enabled }) => ({ id, enabled })),
        codMaxPaise: rupees > 0 ? Math.round(rupees * 100) : 0,
      });
      setSavedCodMax(saved.codMaxPaise || null);
      setCodMax(saved.codMaxPaise ? String(saved.codMaxPaise / 100) : "");
      showNotice("Cash on Delivery limit saved.");
    } catch (error) {
      showError(error, "Unable to save the Cash on Delivery limit.");
    } finally {
      setSaving(false);
    }
  };

  // ---------- shipping charge

  const saveShipping = async (event) => {
    event.preventDefault();
    const charge = Number(shipping.charge || 0);
    const freeAbove = Number(shipping.freeAbove || 0);

    if (!Number.isFinite(charge) || charge < 0 || charge > 100000) {
      showNotice("Shipping charge must be between ₹0 and ₹1,00,000.", "error");
      return;
    }
    if (!Number.isFinite(freeAbove) || freeAbove < 0 || freeAbove > 100000) {
      showNotice("Free shipping amount must be between ₹0 and ₹1,00,000.", "error");
      return;
    }

    setSaving(true);
    try {
      const saved = await saveStoreSetting("shipping", {
        chargePaise: Math.round(charge * 100),
        freeAbovePaise: Math.round(freeAbove * 100),
      });
      setShipping({
        charge: String(Number(saved.chargePaise || 0) / 100),
        freeAbove: saved.freeAbovePaise ? String(Number(saved.freeAbovePaise) / 100) : "",
      });
      showNotice("Shipping charge saved. Checkout uses it from now on.");
    } catch (error) {
      showError(error, "Unable to save the shipping charge.");
    } finally {
      setSaving(false);
    }
  };

  // ---------- filaments (saved together as one list)

  const saveFilaments = async (next, message) => {
    setSaving(true);
    try {
      const saved = await saveStoreSetting("filaments", { items: next.map(toSavedFilament) });
      setFilaments((saved.items || []).map(toViewFilament));
      showNotice(message);
      return true;
    } catch (error) {
      showError(error, "Unable to save the filament options.");
      return false;
    } finally {
      setSaving(false);
    }
  };

  const toggleFilament = (id) =>
    saveFilaments(
      filaments.map((item) => (item.id === id ? { ...item, enabled: !item.enabled } : item)),
      "Filament availability updated."
    );

  const openAddFilament = () => {
    setEditingFilament(null);
    setFilamentForm(emptyFilament);
    setFilamentModal(true);
  };

  const openEditFilament = (item) => {
    setEditingFilament(item.id);
    setFilamentForm({ ...item });
    setFilamentModal(true);
  };

  const saveFilament = async (event) => {
    event.preventDefault();

    const price = Number(filamentForm.price);
    const minQty = Number(filamentForm.minQty);
    const minPrice = Number(filamentForm.minPrice || 0);

    if (!filamentForm.name || !filamentForm.color.trim() || !(price > 0) || !(minQty > 0) || minPrice < 0) {
      showNotice("Please enter valid filament details.", "error");
      return;
    }

    const item = { ...filamentForm, color: filamentForm.color.trim(), price, minQty, minPrice };
    const next = editingFilament
      ? filaments.map((entry) => (entry.id === editingFilament ? { ...item, id: editingFilament } : entry))
      : [...filaments, item];

    if (await saveFilaments(next, editingFilament ? "Filament updated successfully." : "New filament added successfully.")) {
      setFilamentModal(false);
    }
  };

  const deleteFilament = (id) => {
    if (!window.confirm("Are you sure you want to delete this filament option?")) return;
    saveFilaments(filaments.filter((item) => item.id !== id), "Filament deleted.");
  };

  // ---------- delivery locations

  const openAddLocation = () => {
    setEditingLocation(null);
    setLocationForm(emptyLocation);
    setLocationModal(true);
  };

  const openEditLocation = (item) => {
    setEditingLocation(item.id);
    setLocationForm({ ...item });
    setLocationModal(true);
  };

  const saveLocation = async (event) => {
    event.preventDefault();

    const value = String(locationForm.value).trim();

    if (!value || !locationForm.area.trim()) {
      showNotice("Please enter a location and area.", "error");
      return;
    }

    if (locationForm.type === "pincode" && !/^[1-9]\d{5}$/.test(value)) {
      showNotice("Enter a valid 6-digit Indian PIN code.", "error");
      return;
    }

    if (locationForm.type === "pincode_prefix" && !/^[1-9]\d{0,5}$/.test(value)) {
      showNotice("A PIN prefix is 1 to 6 digits, e.g. 641.", "error");
      return;
    }

    const maxDays = Number(locationForm.days);
    const minDays = Math.min(Number(locationForm.minDays ?? maxDays), maxDays);

    const body = {
      name: locationForm.area.trim(),
      matchType: locationForm.type,
      matchValue: value,
      chargePaise: Math.round(Number(locationForm.charge || 0) * 100),
      freeAbovePaise: locationForm.freeAbove === "" ? null : Math.round(Number(locationForm.freeAbove) * 100),
      minDays,
      maxDays,
      codAvailable: Boolean(locationForm.cod),
      isActive: locationForm.enabled,
    };

    setSaving(true);
    try {
      if (editingLocation) {
        const saved = await updateDeliveryZone(editingLocation, body);
        setLocations((current) => current.map((item) => (item.id === editingLocation ? toViewLocation(saved) : item)));
        showNotice("Delivery rule updated.");
      } else {
        const saved = await createDeliveryZone(body);
        setLocations((current) => [...current, toViewLocation(saved)]);
        showNotice("Delivery location added.");
      }
      setLocationModal(false);
    } catch (error) {
      showError(error, "Unable to save the delivery rule.");
    } finally {
      setSaving(false);
    }
  };

  const toggleLocation = async (id) => {
    const item = locations.find((entry) => entry.id === id);
    setSaving(true);
    try {
      const saved = await updateDeliveryZone(id, { isActive: !item.enabled });
      setLocations((current) => current.map((entry) => (entry.id === id ? toViewLocation(saved) : entry)));
      showNotice("Delivery rule updated.");
    } catch (error) {
      showError(error, "Unable to update the delivery rule.");
    } finally {
      setSaving(false);
    }
  };

  const deleteLocation = async (id) => {
    if (!window.confirm("Delete this delivery rule?")) return;
    setSaving(true);
    try {
      await deleteDeliveryZone(id);
      setLocations((current) => current.filter((item) => item.id !== id));
      showNotice("Delivery rule deleted.");
    } catch (error) {
      showError(error, "Unable to delete the delivery rule.");
    } finally {
      setSaving(false);
    }
  };

  const tabs = [
    { id: "payments", label: "Payment Methods", icon: CreditCard },
    { id: "shipping", label: "Shipping Charge", icon: Package },
    { id: "filaments", label: "Filament Spools", icon: Layers },
    { id: "print-pricing", label: "Custom Print Pricing", icon: Calculator },
    { id: "delivery", label: "Delivery Locations", icon: MapPin },
  ];

  const enabledPayments = payments.filter((item) => item.enabled).length;
  const enabledFilaments = filaments.filter((item) => item.enabled).length;
  const enabledLocations = locations.filter((item) => item.enabled).length;
  // Materials the customise page prices (Custom Print Pricing tab).
  const printMaterials = printPricing?.materials || DEFAULT_PRICING.materials;

  if (loading) {
    return (
      <div className="store-management-page">
        <SellerLoading label="Loading store settings..." />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="store-management-page">
        <SellerError message={loadError} onRetry={loadPage} />
      </div>
    );
  }

  return (
    <div className="store-management-page">
      <div className="store-page-heading">
        <div>
          <span className="store-eyebrow">SELLER CONTROL PANEL</span>
          <h1>Store Management</h1>
          <p>Manage your store's payment options, shipping charge, filament pricing and delivery coverage.</p>
        </div>
        <div className="store-heading-icon">
          <Layers size={27} />
        </div>
      </div>

      {notice && (
        <div className={`store-notice ${notice.type === "error" ? "error" : ""}`} role="status">
          {notice.type === "error" ? <AlertCircle size={17} /> : <CheckCircle size={17} />}
          {notice.text}
          <button onClick={() => setNotice(null)} aria-label="Close notification">
            <X size={16} />
          </button>
        </div>
      )}

      <div className="store-stats-grid">
        <div className="store-stat-card">
          <span className="store-stat-icon purple"><CreditCard /></span>
          <div><span>Active Payment Methods</span><strong>{enabledPayments}/{payments.length}</strong></div>
        </div>
        <div className="store-stat-card">
          <span className="store-stat-icon orange"><Calculator /></span>
          <div>
            <span>Custom Print Materials</span>
            <strong>{printMaterials.filter((item) => item.enabled).length}/{printMaterials.length}</strong>
          </div>
        </div>
        <div className="store-stat-card">
          <span className="store-stat-icon orange"><Layers /></span>
          <div>
            <span>Filament Spools for Sale</span>
            <strong>{filaments.length ? `${enabledFilaments}/${filaments.length}` : "None"}</strong>
          </div>
        </div>
        <div className="store-stat-card">
          <span className="store-stat-icon blue"><Truck /></span>
          <div>
            <span>Delivery Rules</span>
            <strong>{locations.length ? `${enabledLocations}/${locations.length}` : "All India"}</strong>
          </div>
        </div>
      </div>

      <div className="store-tabs">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              className={activeTab === tab.id ? "active" : ""}
              onClick={() => {
                setActiveTab(tab.id);
                setSearch("");
              }}
            >
              <Icon size={18} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === "payments" && (
        <section className="store-panel">
          <div className="store-panel-heading">
            <div>
              <h2>Payment Methods</h2>
              <p>Choose which payment options customers can use during checkout.</p>
            </div>
          </div>

          <div className="store-info-banner">
            <AlertCircle size={18} />
            <span>These are storefront preferences. Online payment methods must also be enabled in your payment gateway configuration.</span>
          </div>

          <div className="payment-method-list">
            {payments.map((payment) => (
              <div className="payment-method-item" key={payment.id}>
                <div className="payment-method-icon"><CreditCard size={21} /></div>
                <div className="payment-method-details">
                  <h3>{payment.name}</h3>
                  <p>{payment.description}</p>
                </div>
                <span className={`store-status ${payment.enabled ? "enabled" : "disabled"}`}>
                  {payment.enabled ? "Enabled" : "Disabled"}
                </span>
                <button
                  className={`store-toggle ${payment.enabled ? "on" : ""}`}
                  onClick={() => togglePayment(payment.id)}
                  disabled={saving}
                  aria-label={`Toggle ${payment.name}`}
                >
                  {payment.enabled ? <ToggleRight size={34} /> : <ToggleLeft size={34} />}
                </button>
              </div>
            ))}
          </div>

          <form className="store-shipping-form" onSubmit={saveCodMax}>
            <div className="store-form-grid">
              <label>Largest Cash on Delivery order (₹)
                <input
                  type="number"
                  min="0"
                  max="100000"
                  step="1"
                  value={codMax}
                  onChange={(e) => setCodMax(e.target.value)}
                  placeholder="Optional, leave empty for no limit"
                />
              </label>
            </div>
            <p className="store-cod-note">
              A customer can also have at most 3 Cash on Delivery orders waiting for your confirmation.
            </p>
            <div className="store-modal-actions">
              <button type="submit" className="store-primary-button" disabled={saving}>
                <Save size={16} /> {saving ? "Saving..." : "Save Limit"}
              </button>
            </div>
          </form>
        </section>
      )}

      {activeTab === "shipping" && (
        <section className="store-panel">
          <div className="store-panel-heading">
            <div>
              <h2>Shipping Charge</h2>
              <p>The delivery charge added to every order at checkout. Enter 0 for free shipping.</p>
            </div>
          </div>

          <div className="store-info-banner">
            <AlertCircle size={18} />
            <span>A delivery location with its own charge (Delivery Locations tab) replaces this charge for that area.</span>
          </div>

          <form className="store-shipping-form" onSubmit={saveShipping}>
            <div className="store-form-grid">
              <label>Shipping charge per order (₹)
                <input
                  required
                  type="number"
                  min="0"
                  max="100000"
                  step="1"
                  value={shipping.charge}
                  onChange={(e) => setShipping({ ...shipping, charge: e.target.value })}
                />
              </label>
              <label>Free shipping on orders above (₹)
                <input
                  type="number"
                  min="0"
                  max="100000"
                  step="1"
                  value={shipping.freeAbove}
                  onChange={(e) => setShipping({ ...shipping, freeAbove: e.target.value })}
                  placeholder="Optional, leave empty for none"
                />
              </label>
            </div>
            <div className="store-modal-actions">
              <button type="submit" className="store-primary-button" disabled={saving}>
                <Save size={16} /> {saving ? "Saving..." : "Save Shipping Charge"}
              </button>
            </div>
          </form>
        </section>
      )}

      {activeTab === "print-pricing" && (
        <CustomPrintPricing
          pricing={printPricing}
          onSaved={setPrintPricing}
          showNotice={showNotice}
          showError={showError}
        />
      )}

      {activeTab === "filaments" && (
        <section className="store-panel">
          <div className="store-panel-heading">
            <div>
              <h2>Filament Settings</h2>
              <p>Manage filament types, colors, prices and minimum order requirements.</p>
            </div>
            <button className="store-primary-button" onClick={openAddFilament}>
              <Plus size={17} /> Add Filament
            </button>
          </div>

          <div className="store-toolbar">
            <div className="store-search">
              <Search size={17} />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search filament or color..." />
            </div>
            <span className="store-result-count">{filteredFilaments.length} {filteredFilaments.length === 1 ? "option" : "options"}</span>
          </div>

          <div className="store-table-wrap">
            <table className="store-table">
              <thead>
                <tr>
                  <th>Filament</th>
                  <th>Color</th>
                  <th>Price / kg</th>
                  <th>Minimum Quantity</th>
                  <th>Minimum Price</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredFilaments.map((item) => (
                  <tr key={item.id}>
                    <td><strong>{item.name}</strong><small>{item.diameter} mm diameter</small></td>
                    <td>
                      <span className="filament-color">
                        <i style={{ background: item.colorCode }} />
                        {item.color}
                      </span>
                    </td>
                    <td>₹{Number(item.price).toLocaleString("en-IN")}</td>
                    <td>{item.minQty} kg</td>
                    <td>₹{Number(item.minPrice).toLocaleString("en-IN")}</td>
                    <td>
                      <button className={`store-status-button ${item.enabled ? "enabled" : "disabled"}`} onClick={() => toggleFilament(item.id)} disabled={saving}>
                        {item.enabled ? "Active" : "Inactive"}
                      </button>
                    </td>
                    <td>
                      <div className="store-action-buttons">
                        <button onClick={() => openEditFilament(item)} aria-label="Edit filament"><Pencil size={16} /></button>
                        <button className="delete" onClick={() => deleteFilament(item.id)} aria-label="Delete filament"><Trash2 size={16} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredFilaments.length === 0 && (
                  <tr>
                    <td colSpan="7" className="store-empty">
                      {filaments.length ? "No filament options found." : "No filament options yet. Add the filaments you sell and print with."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <p className="store-footnote">Filament pricing is per kilogram; the minimum order price is a separate checkout requirement. Custom Studio quotes can use these prices.</p>
        </section>
      )}

      {activeTab === "delivery" && (
        <section className="store-panel">
          <div className="store-panel-heading">
            <div>
              <h2>Delivery Locations</h2>
              <p>Allow or block delivery by PIN code, city, area or address rule.</p>
            </div>
            <button className="store-primary-button" onClick={openAddLocation}>
              <Plus size={17} /> Add Location
            </button>
          </div>

          <div className="store-info-banner">
            <MapPin size={18} />
            <span>The most specific rule wins: PIN code, then PIN prefix, then city, then state. Rules apply when online checkout goes live.</span>
          </div>

          <div className="store-toolbar">
            <div className="store-search">
              <Search size={17} />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search PIN code, city or area..." />
            </div>
            <span className="store-result-count">{filteredLocations.length} {filteredLocations.length === 1 ? "rule" : "rules"}</span>
          </div>

          <div className="store-table-wrap">
            <table className="store-table">
              <thead>
                <tr>
                  <th>Rule Type</th>
                  <th>PIN / Location</th>
                  <th>Area / City</th>
                  <th>Delivery Charge</th>
                  <th>Free Above</th>
                  <th>Estimated Days</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredLocations.map((item) => (
                  <tr key={item.id}>
                    <td><span className="location-type">{zoneTypeLabel(item.type)}</span></td>
                    <td><strong>{item.value}</strong></td>
                    <td>{item.area}</td>
                    <td>{Number(item.charge) === 0 ? "Free" : `₹${Number(item.charge).toLocaleString("en-IN")}`}{item.cod && <small>COD available</small>}</td>
                    <td>{item.freeAbove === "" ? "—" : `₹${Number(item.freeAbove).toLocaleString("en-IN")}`}</td>
                    <td>{item.minDays != null && item.minDays !== item.days ? `${item.minDays}-${item.days}` : item.days} days</td>
                    <td>
                      <button className={`store-status-button ${item.enabled ? "enabled" : "disabled"}`} onClick={() => toggleLocation(item.id)} disabled={saving}>
                        {item.enabled ? "Allowed" : "Blocked"}
                      </button>
                    </td>
                    <td>
                      <div className="store-action-buttons">
                        <button onClick={() => openEditLocation(item)} aria-label="Edit location"><Pencil size={16} /></button>
                        <button className="delete" onClick={() => deleteLocation(item.id)} aria-label="Delete location"><Trash2 size={16} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredLocations.length === 0 && (
                  <tr>
                    <td colSpan="8" className="store-empty">
                      {locations.length ? "No delivery rules found." : "No delivery rules yet. Add the PIN codes, cities or states you deliver to."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {filamentModal && (
        <div className="store-modal-overlay" onClick={() => setFilamentModal(false)}>
          <form className="store-modal" onClick={(e) => e.stopPropagation()} onSubmit={saveFilament}>
            <div className="store-modal-heading">
              <div>
                <h2>{editingFilament ? "Edit Filament" : "Add New Filament"}</h2>
                <p>Configure the material option and its pricing.</p>
              </div>
              <button type="button" onClick={() => setFilamentModal(false)}><X /></button>
            </div>

            <div className="store-form-grid">
              <label>Filament Type
                <select value={filamentForm.name} onChange={(e) => setFilamentForm({ ...filamentForm, name: e.target.value })}>
                  <option>PLA</option><option>PETG</option><option>TPU</option><option>PVA</option><option>ABS</option><option>ASA</option><option>Other</option>
                </select>
              </label>
              <label>Color Name
                <input required value={filamentForm.color} onChange={(e) => setFilamentForm({ ...filamentForm, color: e.target.value })} placeholder="e.g. Red" />
              </label>
              <label>Color Picker
                <input className="store-color-input" type="color" value={filamentForm.colorCode} onChange={(e) => setFilamentForm({ ...filamentForm, colorCode: e.target.value })} />
              </label>
              <label>Price per kg (₹)
                <input required type="number" min="1" step="0.01" value={filamentForm.price} onChange={(e) => setFilamentForm({ ...filamentForm, price: e.target.value })} placeholder="800" />
              </label>
              <label>Minimum Order Quantity (kg)
                <input required type="number" min="0.01" step="0.01" value={filamentForm.minQty} onChange={(e) => setFilamentForm({ ...filamentForm, minQty: e.target.value })} />
              </label>
              <label>Minimum Order Price (₹)
                <input type="number" min="0" step="0.01" value={filamentForm.minPrice} onChange={(e) => setFilamentForm({ ...filamentForm, minPrice: e.target.value })} placeholder="800" />
              </label>
              <label>Filament Diameter (mm)
                <input required type="number" min="0.1" step="0.01" value={filamentForm.diameter} onChange={(e) => setFilamentForm({ ...filamentForm, diameter: e.target.value })} />
              </label>
            </div>

            <div className="store-modal-actions">
              <button type="button" className="store-secondary-button" onClick={() => setFilamentModal(false)}>Cancel</button>
              <button type="submit" className="store-primary-button" disabled={saving}><Save size={16} /> {saving ? "Saving..." : "Save Filament"}</button>
            </div>
          </form>
        </div>
      )}

      {locationModal && (
        <div className="store-modal-overlay" onClick={() => setLocationModal(false)}>
          <form className="store-modal" onClick={(e) => e.stopPropagation()} onSubmit={saveLocation}>
            <div className="store-modal-heading">
              <div>
                <h2>{editingLocation ? "Edit Delivery Rule" : "Add Delivery Location"}</h2>
                <p>Set the locations where your store accepts deliveries.</p>
              </div>
              <button type="button" onClick={() => setLocationModal(false)}><X /></button>
            </div>

            <div className="store-form-grid">
              <label>Rule Type
                <select value={locationForm.type} onChange={(e) => setLocationForm({ ...locationForm, type: e.target.value, value: "" })}>
                  {ZONE_TYPES.map((type) => (
                    <option key={type.value} value={type.value}>{type.label}</option>
                  ))}
                </select>
              </label>
              <label>{locationForm.type === "pincode" ? "6-digit PIN Code" : locationForm.type === "pincode_prefix" ? "PIN Prefix (e.g. 641)" : zoneTypeLabel(locationForm.type)}
                <input required maxLength={100} value={locationForm.value} onChange={(e) => setLocationForm({ ...locationForm, value: e.target.value })} placeholder={locationForm.type === "pincode" ? "641001" : locationForm.type === "pincode_prefix" ? "641" : locationForm.type === "state" ? "Tamil Nadu" : "Coimbatore"} />
              </label>
              <label>District / City / Area
                <input required value={locationForm.area} onChange={(e) => setLocationForm({ ...locationForm, area: e.target.value })} placeholder="Coimbatore" />
              </label>
              <label>Delivery Charge (₹)
                <input required type="number" min="0" value={locationForm.charge} onChange={(e) => setLocationForm({ ...locationForm, charge: e.target.value })} />
              </label>
              <label>Free Delivery Above (₹)
                <input type="number" min="1" value={locationForm.freeAbove} onChange={(e) => setLocationForm({ ...locationForm, freeAbove: e.target.value })} placeholder="Optional" />
              </label>
              <label>Estimated Delivery (days)
                <input required type="number" min="1" max="60" value={locationForm.days} onChange={(e) => setLocationForm({ ...locationForm, days: e.target.value, minDays: undefined })} />
              </label>
              <label className="store-checkbox-label">
                <input type="checkbox" checked={locationForm.cod} onChange={(e) => setLocationForm({ ...locationForm, cod: e.target.checked })} />
                Cash on Delivery available here
              </label>
            </div>

            <div className="store-modal-actions">
              <button type="button" className="store-secondary-button" onClick={() => setLocationModal(false)}>Cancel</button>
              <button type="submit" className="store-primary-button" disabled={saving}><Save size={16} /> {saving ? "Saving..." : "Save Location"}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

