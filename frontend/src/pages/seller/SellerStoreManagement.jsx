
import { useMemo, useState } from "react";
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
  IndianRupee,
  Truck,
  Package,
} from "lucide-react";

import "../../styles/seller/seller-store-management.css";

const initialPayments = [
  { id: 1, name: "UPI", description: "Google Pay, PhonePe, Paytm and other UPI apps", enabled: true },
  { id: 2, name: "Credit Card", description: "Visa, Mastercard and other supported cards", enabled: true },
  { id: 3, name: "Debit Card", description: "Domestic and supported international debit cards", enabled: true },
  { id: 4, name: "Net Banking", description: "Online bank payments", enabled: true },
  { id: 5, name: "Cash on Delivery", description: "Pay when your order is delivered", enabled: false },
];

const initialFilaments = [
  { id: 1, name: "PLA", color: "White", colorCode: "#FFFFFF", price: 800, minQty: 1, minPrice: 800, diameter: "1.75", enabled: true },
  { id: 2, name: "PLA", color: "Black", colorCode: "#222222", price: 850, minQty: 1, minPrice: 850, diameter: "1.75", enabled: true },
  { id: 3, name: "PETG", color: "Black", colorCode: "#222222", price: 1100, minQty: 1, minPrice: 1100, diameter: "1.75", enabled: true },
  { id: 4, name: "TPU", color: "Blue", colorCode: "#2563EB", price: 1600, minQty: 1, minPrice: 1600, diameter: "1.75", enabled: true },
  { id: 5, name: "PVA", color: "Natural", colorCode: "#E9DCC5", price: 2200, minQty: 1, minPrice: 2200, diameter: "1.75", enabled: false },
];

const initialLocations = [
  { id: 1, type: "Pincode", value: "641001", area: "Coimbatore", charge: 50, days: 2, enabled: true },
  { id: 2, type: "Pincode", value: "641002", area: "R.S. Puram", charge: 60, days: 2, enabled: true },
  { id: 3, type: "City", value: "Coimbatore", area: "Tamil Nadu", charge: 80, days: 3, enabled: true },
  { id: 4, type: "Pincode", value: "600001", area: "Chennai", charge: 100, days: 4, enabled: false },
];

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
  type: "Pincode",
  value: "",
  area: "",
  charge: 50,
  days: 3,
  enabled: true,
};

export default function SellerStoreManagement() {
  const [activeTab, setActiveTab] = useState("payments");
  const [payments, setPayments] = useState(initialPayments);
  const [filaments, setFilaments] = useState(initialFilaments);
  const [locations, setLocations] = useState(initialLocations);
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState("");

  const [filamentModal, setFilamentModal] = useState(false);
  const [locationModal, setLocationModal] = useState(false);
  const [editingFilament, setEditingFilament] = useState(null);
  const [editingLocation, setEditingLocation] = useState(null);
  const [filamentForm, setFilamentForm] = useState(emptyFilament);
  const [locationForm, setLocationForm] = useState(emptyLocation);

  const showNotice = (message) => {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 3000);
  };

  const filteredFilaments = useMemo(() => {
    const term = search.toLowerCase();
    return filaments.filter((item) =>
      `${item.name} ${item.color}`.toLowerCase().includes(term)
    );
  }, [filaments, search]);

  const filteredLocations = useMemo(() => {
    const term = search.toLowerCase();
    return locations.filter((item) =>
      `${item.type} ${item.value} ${item.area}`.toLowerCase().includes(term)
    );
  }, [locations, search]);

  const togglePayment = (id) => {
    setPayments((current) =>
      current.map((item) =>
        item.id === id ? { ...item, enabled: !item.enabled } : item
      )
    );
    showNotice("Payment method setting updated.");
  };

  const toggleFilament = (id) => {
    setFilaments((current) =>
      current.map((item) =>
        item.id === id ? { ...item, enabled: !item.enabled } : item
      )
    );
    showNotice("Filament availability updated.");
  };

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

  const saveFilament = (event) => {
    event.preventDefault();

    const price = Number(filamentForm.price);
    const minQty = Number(filamentForm.minQty);
    const minPrice = Number(filamentForm.minPrice);

    if (!filamentForm.name || !filamentForm.color.trim() || price <= 0 || minQty <= 0 || minPrice < 0) {
      showNotice("Please enter valid filament details.");
      return;
    }

    if (editingFilament) {
      setFilaments((current) =>
        current.map((item) =>
          item.id === editingFilament
            ? { ...filamentForm, id: editingFilament, price, minQty, minPrice }
            : item
        )
      );
      showNotice("Filament updated successfully.");
    } else {
      setFilaments((current) => [
        ...current,
        {
          ...filamentForm,
          id: Date.now(),
          price,
          minQty,
          minPrice,
        },
      ]);
      showNotice("New filament added successfully.");
    }

    setFilamentModal(false);
  };

  const deleteFilament = (id) => {
    if (!window.confirm("Are you sure you want to delete this filament option?")) return;
    setFilaments((current) => current.filter((item) => item.id !== id));
    showNotice("Filament deleted.");
  };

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

  const saveLocation = (event) => {
    event.preventDefault();

    if (!locationForm.value.trim() || !locationForm.area.trim()) {
      showNotice("Please enter a location and area.");
      return;
    }

    if (locationForm.type === "Pincode" && !/^\d{6}$/.test(locationForm.value.trim())) {
      showNotice("Enter a valid 6-digit Indian PIN code.");
      return;
    }

    const updated = {
      ...locationForm,
      value: locationForm.value.trim(),
      area: locationForm.area.trim(),
      charge: Number(locationForm.charge),
      days: Number(locationForm.days),
    };

    if (editingLocation) {
      setLocations((current) =>
        current.map((item) =>
          item.id === editingLocation ? { ...updated, id: editingLocation } : item
        )
      );
      showNotice("Delivery rule updated.");
    } else {
      setLocations((current) => [
        ...current,
        { ...updated, id: Date.now() },
      ]);
      showNotice("Delivery location added.");
    }

    setLocationModal(false);
  };

  const toggleLocation = (id) => {
    setLocations((current) =>
      current.map((item) =>
        item.id === id ? { ...item, enabled: !item.enabled } : item
      )
    );
    showNotice("Delivery rule updated.");
  };

  const deleteLocation = (id) => {
    if (!window.confirm("Delete this delivery rule?")) return;
    setLocations((current) => current.filter((item) => item.id !== id));
    showNotice("Delivery rule deleted.");
  };

  const tabs = [
    { id: "payments", label: "Payment Methods", icon: CreditCard },
    { id: "filaments", label: "Filament Settings", icon: Layers },
    { id: "delivery", label: "Delivery Locations", icon: MapPin },
  ];

  const enabledPayments = payments.filter((item) => item.enabled).length;
  const enabledFilaments = filaments.filter((item) => item.enabled).length;
  const enabledLocations = locations.filter((item) => item.enabled).length;

  return (
    <div className="store-management-page">
      <div className="store-page-heading">
        <div>
          <span className="store-eyebrow">SELLER CONTROL PANEL</span>
          <h1>Store Management</h1>
          <p>Manage your store's payment options, filament pricing and delivery coverage.</p>
        </div>
        <div className="store-heading-icon">
          <Layers size={27} />
        </div>
      </div>

      {notice && (
        <div className="store-notice">
          <CheckCircle size={17} />
          {notice}
          <button onClick={() => setNotice("")} aria-label="Close notification">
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
          <span className="store-stat-icon orange"><Layers /></span>
          <div><span>Active Filament Options</span><strong>{enabledFilaments}/{filaments.length}</strong></div>
        </div>
        <div className="store-stat-card">
          <span className="store-stat-icon blue"><Truck /></span>
          <div><span>Active Delivery Rules</span><strong>{enabledLocations}/{locations.length}</strong></div>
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
                  aria-label={`Toggle ${payment.name}`}
                >
                  {payment.enabled ? <ToggleRight size={34} /> : <ToggleLeft size={34} />}
                </button>
              </div>
            ))}
          </div>
        </section>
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
            <span className="store-result-count">{filteredFilaments.length} options</span>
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
                      <button className={`store-status-button ${item.enabled ? "enabled" : "disabled"}`} onClick={() => toggleFilament(item.id)}>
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
                {filteredFilaments.length === 0 && <tr><td colSpan="7" className="store-empty">No filament options found.</td></tr>}
              </tbody>
            </table>
          </div>
          <p className="store-footnote">Prices are sample values. Filament pricing is displayed per kilogram; minimum order price is a separate checkout requirement.</p>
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
            <span>Specific PIN-code rules should take priority over broader city or area rules when checkout is connected.</span>
          </div>

          <div className="store-toolbar">
            <div className="store-search">
              <Search size={17} />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search PIN code, city or area..." />
            </div>
            <span className="store-result-count">{filteredLocations.length} rules</span>
          </div>

          <div className="store-table-wrap">
            <table className="store-table">
              <thead>
                <tr>
                  <th>Rule Type</th>
                  <th>PIN / Location</th>
                  <th>Area / City</th>
                  <th>Delivery Charge</th>
                  <th>Estimated Days</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredLocations.map((item) => (
                  <tr key={item.id}>
                    <td><span className="location-type">{item.type}</span></td>
                    <td><strong>{item.value}</strong></td>
                    <td>{item.area}</td>
                    <td>₹{Number(item.charge).toLocaleString("en-IN")}</td>
                    <td>{item.days} days</td>
                    <td>
                      <button className={`store-status-button ${item.enabled ? "enabled" : "disabled"}`} onClick={() => toggleLocation(item.id)}>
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
                {filteredLocations.length === 0 && <tr><td colSpan="7" className="store-empty">No delivery rules found.</td></tr>}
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
                <input required type="number" min="1" value={filamentForm.price} onChange={(e) => setFilamentForm({ ...filamentForm, price: e.target.value })} placeholder="800" />
              </label>
              <label>Minimum Order Quantity (kg)
                <input required type="number" min="0.01" step="0.01" value={filamentForm.minQty} onChange={(e) => setFilamentForm({ ...filamentForm, minQty: e.target.value })} />
              </label>
              <label>Minimum Order Price (₹)
                <input required type="number" min="0" value={filamentForm.minPrice} onChange={(e) => setFilamentForm({ ...filamentForm, minPrice: e.target.value })} placeholder="800" />
              </label>
              <label>Filament Diameter (mm)
                <input required type="number" min="0.1" step="0.01" value={filamentForm.diameter} onChange={(e) => setFilamentForm({ ...filamentForm, diameter: e.target.value })} />
              </label>
            </div>

            <div className="store-modal-actions">
              <button type="button" className="store-secondary-button" onClick={() => setFilamentModal(false)}>Cancel</button>
              <button type="submit" className="store-primary-button"><Save size={16} /> Save Filament</button>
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
                  <option> Pincode </option>
                  <option>City</option>
                  <option>Area</option>
                </select>
              </label>
              <label>{locationForm.type === "Pincode" ? "6-digit PIN Code" : locationForm.type}
                <input required value={locationForm.value} onChange={(e) => setLocationForm({ ...locationForm, value: e.target.value })} placeholder={locationForm.type === "Pincode" ? "641001" : "Enter location"} />
              </label>
              <label>District / City / Area
                <input required value={locationForm.area} onChange={(e) => setLocationForm({ ...locationForm, area: e.target.value })} placeholder="Coimbatore" />
              </label>
              <label>Delivery Charge (₹)
                <input required type="number" min="0" value={locationForm.charge} onChange={(e) => setLocationForm({ ...locationForm, charge: e.target.value })} />
              </label>
              <label>Estimated Delivery (days)
                <input required type="number" min="1" value={locationForm.days} onChange={(e) => setLocationForm({ ...locationForm, days: e.target.value })} />
              </label>
            </div>

            <div className="store-modal-actions">
              <button type="button" className="store-secondary-button" onClick={() => setLocationModal(false)}>Cancel</button>
              <button type="submit" className="store-primary-button"><Save size={16} /> Save Location</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

