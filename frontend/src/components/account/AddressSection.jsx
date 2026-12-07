import { useCallback, useEffect, useRef, useState } from "react";
import {
  MapPin,
  Plus,
  Home,
  Briefcase,
  Pencil,
  Trash2,
  Star,
  X,
  Save,
  LocateFixed,
  Loader2,
  ExternalLink,
  RefreshCw,
} from "lucide-react";

import {
  getAddresses,
  createAddress,
  updateAddress,
  deleteAddress as deleteAddressRequest,
  setDefaultAddress as setDefaultAddressRequest,
} from "../../services/accountService";
import { getApiErrorMessage } from "../../services/api";
import {
  getCurrentPosition,
  reverseGeocode,
  getMapLink,
  isLiveLocationSupported,
} from "../../utils/liveLocation";

const TYPE_LABELS = { home: "Home", work: "Work", other: "Other" };

const emptyAddress = {
  addressType: "home",
  fullName: "",
  phone: "",
  addressLine1: "",
  addressLine2: "",
  landmark: "",
  city: "",
  state: "",
  postalCode: "",
  isDefault: false,
  latitude: null,
  longitude: null,
};

// API row -> form fields
const toForm = (address) => ({
  addressType: address.address_type || "home",
  fullName: address.full_name || "",
  phone: address.phone || "",
  addressLine1: address.address_line1 || "",
  addressLine2: address.address_line2 || "",
  landmark: address.landmark || "",
  city: address.city || "",
  state: address.state || "",
  postalCode: address.postal_code || "",
  isDefault: Boolean(address.is_default),
  latitude: address.latitude ?? null,
  longitude: address.longitude ?? null,
});

const hasCoordinates = (item) =>
  item.latitude !== null &&
  item.latitude !== undefined &&
  item.longitude !== null &&
  item.longitude !== undefined;

const validate = (form) => {
  if (form.fullName.trim().length < 2) return "Enter the full name for delivery.";
  if (!/^\+?[0-9]{10,15}$/.test(form.phone.replace(/[\s\-()]/g, "")))
    return "Enter a valid phone number (10 to 15 digits).";
  if (!form.addressLine1.trim()) return "Enter the street address.";
  if (!form.city.trim()) return "Enter the city.";
  if (!form.state.trim()) return "Enter the state.";
  if (!/^[1-9][0-9]{5}$/.test(form.postalCode.replace(/\s/g, "")))
    return "Enter a valid 6-digit PIN code.";
  return "";
};

const AddressSection = ({ profile }) => {
  const [addresses, setAddresses] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState(null);
  const [pendingId, setPendingId] = useState(null);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState(emptyAddress);
  const [formError, setFormError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const [locating, setLocating] = useState(false);
  const [locationNote, setLocationNote] = useState("");
  const locateRequestRef = useRef(0);

  const loadAddresses = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setIsLoading(true);
    setLoadError("");

    try {
      setAddresses(await getAddresses());
    } catch (error) {
      setLoadError(getApiErrorMessage(error, "Unable to load your addresses."));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAddresses();
  }, [loadAddresses]);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(() => setNotice(null), 3500);
    return () => clearTimeout(timer);
  }, [notice]);

  const closeForm = () => {
    if (isSaving) return;
    locateRequestRef.current += 1; // ignore a location lookup still running
    setLocating(false);
    setShowForm(false);
    setEditingId(null);
    setFormError("");
    setLocationNote("");
  };

  const openAddForm = ({ useLocation = false } = {}) => {
    setEditingId(null);
    setFormData({
      ...emptyAddress,
      fullName: profile?.full_name || "",
      phone: profile?.phone || "",
      isDefault: addresses.length === 0,
    });
    setFormError("");
    setLocationNote("");
    setShowForm(true);

    if (useLocation) fillFromLiveLocation();
  };

  const openEditForm = (address) => {
    setEditingId(address.id);
    setFormData(toForm(address));
    setFormError("");
    setLocationNote("");
    setShowForm(true);
  };

  const handleChange = (event) => {
    const { name, value } = event.target;
    setFormData((previous) => ({ ...previous, [name]: value }));
  };

  // Fills the form from the device location. Keeps anything the lookup
  // could not determine, so the user only completes the missing fields.
  async function fillFromLiveLocation() {
    if (locating) return;

    const requestId = ++locateRequestRef.current;
    setLocating(true);
    setFormError("");
    setLocationNote("Finding your location...");

    try {
      const position = await getCurrentPosition();
      if (requestId !== locateRequestRef.current) return;

      setFormData((previous) => ({
        ...previous,
        latitude: position.latitude,
        longitude: position.longitude,
      }));

      setLocationNote("Location found. Looking up the address...");

      try {
        const found = await reverseGeocode(position);
        if (requestId !== locateRequestRef.current) return;

        setFormData((previous) => ({
          ...previous,
          addressLine1: found.addressLine1 || previous.addressLine1,
          addressLine2: found.addressLine2 || previous.addressLine2,
          landmark: found.landmark || previous.landmark,
          city: found.city || previous.city,
          state: found.state || previous.state,
          postalCode: found.postalCode || previous.postalCode,
        }));

        setLocationNote(
          `Location captured (accurate to about ${position.accuracy} m). ` +
            "Check the details, add your house or flat number, then save."
        );
      } catch {
        if (requestId !== locateRequestRef.current) return;
        setLocationNote(
          "Location captured, but the address could not be looked up. " +
            "Please type the address; the map location will still be saved."
        );
      }
    } catch (error) {
      if (requestId !== locateRequestRef.current) return;
      setLocationNote("");
      setFormError(error.message);
    } finally {
      if (requestId === locateRequestRef.current) setLocating(false);
    }
  }

  const clearLocation = () => {
    setFormData((previous) => ({ ...previous, latitude: null, longitude: null }));
    setLocationNote("");
  };

  const handleSave = async (event) => {
    event.preventDefault();
    if (isSaving || locating) return;

    const problem = validate(formData);
    if (problem) {
      setFormError(problem);
      return;
    }

    setIsSaving(true);
    setFormError("");

    const payload = {
      addressType: formData.addressType,
      fullName: formData.fullName.trim(),
      phone: formData.phone.trim(),
      addressLine1: formData.addressLine1.trim(),
      addressLine2: formData.addressLine2.trim() || null,
      landmark: formData.landmark.trim() || null,
      city: formData.city.trim(),
      state: formData.state.trim(),
      postalCode: formData.postalCode.trim(),
      isDefault: formData.isDefault,
      latitude: hasCoordinates(formData) ? Number(formData.latitude) : null,
      longitude: hasCoordinates(formData) ? Number(formData.longitude) : null,
    };

    try {
      const saved = editingId
        ? await updateAddress(editingId, payload)
        : await createAddress(payload);

      setShowForm(false);
      setEditingId(null);
      setLocationNote("");

      setNotice({
        type: "success",
        text:
          saved?.coordinates_saved === false && payload.latitude !== null
            ? "Address saved. The map location could not be stored yet."
            : editingId
              ? "Address updated."
              : "Address saved.",
      });

      await loadAddresses({ silent: true });
    } catch (error) {
      setFormError(getApiErrorMessage(error, "Unable to save the address."));
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (address) => {
    if (pendingId) return;
    if (!window.confirm("Are you sure you want to delete this address?")) return;

    setPendingId(address.id);

    try {
      await deleteAddressRequest(address.id);
      setNotice({ type: "success", text: "Address deleted." });
      await loadAddresses({ silent: true });
    } catch (error) {
      setNotice({ type: "error", text: getApiErrorMessage(error, "Unable to delete the address.") });
    } finally {
      setPendingId(null);
    }
  };

  const handleSetDefault = async (address) => {
    if (pendingId) return;
    setPendingId(address.id);

    try {
      await setDefaultAddressRequest(address.id);
      setNotice({ type: "success", text: "Default address updated." });
      await loadAddresses({ silent: true });
    } catch (error) {
      setNotice({ type: "error", text: getApiErrorMessage(error, "Unable to update the default address.") });
    } finally {
      setPendingId(null);
    }
  };

  const formHasLocation = hasCoordinates(formData);

  return (
    <div className="address-section">

      <div className="address-page-heading">
        <div>
          <h2>My Addresses</h2>
          <p>Manage your saved delivery addresses.</p>
        </div>

        <div className="address-heading-actions">
          {isLiveLocationSupported() && (
            <button
              type="button"
              className="address-location-button"
              onClick={() => openAddForm({ useLocation: true })}
              disabled={isLoading || Boolean(loadError)}
            >
              <LocateFixed size={17} />
              Use Live Location
            </button>
          )}

          <button
            type="button"
            className="address-add-button"
            onClick={() => openAddForm()}
            disabled={isLoading || Boolean(loadError)}
          >
            <Plus size={17} />
            Add New Address
          </button>
        </div>
      </div>

      <div className="address-info-banner">
        <MapPin size={21} />
        <div>
          <strong>Your Delivery Locations</strong>
          <p>
            Save your addresses to make checkout faster and easier.
            Use your live location to fill the address automatically.
          </p>
        </div>
      </div>

      {notice && (
        <p className={`account-notice ${notice.type}`} role="status">
          {notice.text}
        </p>
      )}

      {isLoading ? (
        <div className="account-state">
          <Loader2 size={26} className="account-spin" />
          <p>Loading your addresses...</p>
        </div>
      ) : loadError ? (
        <div className="account-state error">
          <p>{loadError}</p>
          <button type="button" onClick={() => loadAddresses()}>
            <RefreshCw size={15} /> Try Again
          </button>
        </div>
      ) : addresses.length === 0 ? (
        <div className="account-state">
          <MapPin size={30} />
          <h3>No saved addresses yet</h3>
          <p>Add a delivery address, or use your live location to fill it in.</p>
        </div>
      ) : (
        <div className="address-grid">
          {addresses.map((item) => {
            const Icon = item.address_type === "work" ? Briefcase : Home;
            const isPending = pendingId === item.id;

            return (
              <div
                className={`address-card ${isPending ? "is-pending" : ""}`}
                key={item.id}
              >
                <div className="address-card-top">
                  <div className="address-type">
                    <Icon size={19} />
                    <span>{TYPE_LABELS[item.address_type] || "Address"}</span>
                  </div>

                  {item.is_default && (
                    <span className="address-default-badge">
                      <Star size={12} />
                      Default
                    </span>
                  )}
                </div>

                <div className="address-card-details">
                  <h3>{item.full_name}</h3>
                  <p>{item.phone}</p>

                  <p className="address-full-text">
                    {[
                      item.address_line1,
                      item.address_line2,
                      item.landmark && `Near ${item.landmark}`,
                      item.city,
                      item.state,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                    {item.postal_code ? ` - ${item.postal_code}` : ""}
                  </p>

                  {hasCoordinates(item) && (
                    <a
                      className="address-map-link"
                      href={getMapLink(item)}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <MapPin size={14} />
                      View on map
                      <ExternalLink size={12} />
                    </a>
                  )}
                </div>

                <div className="address-card-actions">
                  <button
                    type="button"
                    className="address-edit-button"
                    onClick={() => openEditForm(item)}
                    disabled={isPending}
                  >
                    <Pencil size={15} />
                    Edit
                  </button>

                  <button
                    type="button"
                    className="address-delete-button"
                    onClick={() => handleDelete(item)}
                    disabled={isPending}
                  >
                    <Trash2 size={15} />
                    Delete
                  </button>

                  {!item.is_default && (
                    <button
                      type="button"
                      className="address-set-default"
                      onClick={() => handleSetDefault(item)}
                      disabled={isPending}
                    >
                      Set Default
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showForm && (
        <div className="address-modal-overlay" onClick={closeForm}>
          <div
            className="address-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="address-form-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="address-modal-heading">
              <div>
                <h3 id="address-form-title">
                  {editingId ? "Edit Address" : "Add New Address"}
                </h3>
                <p>Enter your delivery information.</p>
              </div>

              <button
                type="button"
                onClick={closeForm}
                aria-label="Close address form"
                disabled={isSaving}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSave} noValidate>

              {isLiveLocationSupported() && (
                <div className="address-live-location">
                  <button
                    type="button"
                    className="address-location-button"
                    onClick={fillFromLiveLocation}
                    disabled={locating || isSaving}
                  >
                    {locating ? (
                      <Loader2 size={16} className="account-spin" />
                    ) : (
                      <LocateFixed size={16} />
                    )}
                    {locating
                      ? "Locating..."
                      : formHasLocation
                        ? "Update Live Location"
                        : "Use Live Location"}
                  </button>

                  {formHasLocation && !locating && (
                    <span className="address-location-tags">
                      <a
                        href={getMapLink(formData)}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        View on map
                      </a>
                      <button type="button" onClick={clearLocation}>
                        Remove location
                      </button>
                    </span>
                  )}

                  {locationNote && (
                    <p className="address-location-note" role="status">
                      {locationNote}
                    </p>
                  )}
                </div>
              )}

              <div className="address-form-grid">

                <div className="address-form-group">
                  <label htmlFor="address-type">Address Type</label>
                  <select
                    id="address-type"
                    name="addressType"
                    value={formData.addressType}
                    onChange={handleChange}
                  >
                    <option value="home">Home</option>
                    <option value="work">Work</option>
                    <option value="other">Other</option>
                  </select>
                </div>

                <div className="address-form-group">
                  <label htmlFor="address-name">Full Name</label>
                  <input
                    id="address-name"
                    name="fullName"
                    value={formData.fullName}
                    onChange={handleChange}
                    placeholder="Enter full name"
                    maxLength={100}
                    autoComplete="name"
                    required
                  />
                </div>

                <div className="address-form-group">
                  <label htmlFor="address-phone">Phone Number</label>
                  <input
                    id="address-phone"
                    name="phone"
                    type="tel"
                    value={formData.phone}
                    onChange={handleChange}
                    placeholder="10-digit mobile number"
                    maxLength={20}
                    autoComplete="tel"
                    required
                  />
                </div>

                <div className="address-form-group">
                  <label htmlFor="address-landmark">Landmark (optional)</label>
                  <input
                    id="address-landmark"
                    name="landmark"
                    value={formData.landmark}
                    onChange={handleChange}
                    placeholder="Nearby landmark"
                    maxLength={150}
                  />
                </div>

                <div className="address-form-group full">
                  <label htmlFor="address-line1">Street Address</label>
                  <textarea
                    id="address-line1"
                    name="addressLine1"
                    value={formData.addressLine1}
                    onChange={handleChange}
                    placeholder="House / flat number, street"
                    maxLength={255}
                    autoComplete="address-line1"
                    required
                  />
                </div>

                <div className="address-form-group full">
                  <label htmlFor="address-line2">Area / Locality (optional)</label>
                  <input
                    id="address-line2"
                    name="addressLine2"
                    value={formData.addressLine2}
                    onChange={handleChange}
                    placeholder="Area, locality"
                    maxLength={255}
                    autoComplete="address-line2"
                  />
                </div>

                <div className="address-form-group">
                  <label htmlFor="address-city">City</label>
                  <input
                    id="address-city"
                    name="city"
                    value={formData.city}
                    onChange={handleChange}
                    placeholder="Enter city"
                    maxLength={100}
                    autoComplete="address-level2"
                    required
                  />
                </div>

                <div className="address-form-group">
                  <label htmlFor="address-state">State</label>
                  <input
                    id="address-state"
                    name="state"
                    value={formData.state}
                    onChange={handleChange}
                    placeholder="Enter state"
                    maxLength={100}
                    autoComplete="address-level1"
                    required
                  />
                </div>

                <div className="address-form-group">
                  <label htmlFor="address-pin">PIN Code</label>
                  <input
                    id="address-pin"
                    name="postalCode"
                    value={formData.postalCode}
                    onChange={handleChange}
                    placeholder="6-digit PIN code"
                    inputMode="numeric"
                    maxLength={7}
                    autoComplete="postal-code"
                    required
                  />
                </div>

              </div>

              <label className="address-default-checkbox">
                <input
                  type="checkbox"
                  checked={formData.isDefault}
                  onChange={(event) =>
                    setFormData((previous) => ({
                      ...previous,
                      isDefault: event.target.checked,
                    }))
                  }
                  disabled={!editingId && addresses.length === 0}
                />
                Set as default delivery address
              </label>

              {formError && (
                <p className="account-notice error" role="alert">
                  {formError}
                </p>
              )}

              <div className="address-modal-actions">
                <button
                  type="button"
                  className="address-cancel-button"
                  onClick={closeForm}
                  disabled={isSaving}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="address-save-button"
                  disabled={isSaving || locating}
                >
                  <Save size={16} />
                  {isSaving
                    ? "Saving..."
                    : editingId
                      ? "Update Address"
                      : "Save Address"}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

    </div>
  );
};

export default AddressSection;
