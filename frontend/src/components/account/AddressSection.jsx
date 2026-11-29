import { useState } from "react";
import {
  MapPin,
  Plus,
  Home,
  Briefcase,
  Pencil,
  Trash2,
  Star,
  X,
  Save
} from "lucide-react";

const initialAddresses = [
  {
    id: 1,
    type: "Home",
    name: "Customer Name",
    phone: "",
    address: "Enter your home address",
    city: "Chennai",
    state: "Tamil Nadu",
    pincode: "",
    isDefault: true
  },
  {
    id: 2,
    type: "Work",
    name: "Customer Name",
    phone: "",
    address: "Enter your work address",
    city: "Chennai",
    state: "Tamil Nadu",
    pincode: "",
    isDefault: false
  }
];

const emptyAddress = {
  type: "Home",
  name: "",
  phone: "",
  address: "",
  city: "",
  state: "",
  pincode: "",
  isDefault: false
};

const AddressSection = () => {
  const [addresses, setAddresses] = useState(initialAddresses);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState(emptyAddress);

  const openAddForm = () => {
    setEditingId(null);
    setFormData({ ...emptyAddress });
    setShowForm(true);
  };

  const openEditForm = (address) => {
    setEditingId(address.id);
    setFormData({ ...address });
    setShowForm(true);
  };

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
  };

  const handleSave = (e) => {
    e.preventDefault();

    let updated = [...addresses];

    if (formData.isDefault || updated.length === 0) {
      updated = updated.map(item => ({
        ...item,
        isDefault: false
      }));
    }

    if (editingId) {
      updated = updated.map(item =>
        item.id === editingId
          ? { ...formData, id: editingId }
          : item
      );
    } else {
      updated.push({
        ...formData,
        id: Date.now(),
        isDefault: formData.isDefault || updated.length === 0
      });
    }

    setAddresses(updated);
    setShowForm(false);
    setEditingId(null);
    setFormData({ ...emptyAddress });
  };

  const deleteAddress = (id) => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this address?"
    );

    if (!confirmed) return;

    setAddresses(previous => {
      const remaining = previous.filter(item => item.id !== id);

      if (remaining.length > 0 && !remaining.some(item => item.isDefault)) {
        remaining[0].isDefault = true;
      }

      return remaining;
    });
  };

  const setDefaultAddress = (id) => {
    setAddresses(previous =>
      previous.map(item => ({
        ...item,
        isDefault: item.id === id
      }))
    );
  };

  return (
    <div className="address-section">

      <div className="address-page-heading">
        <div>
          <h2>My Addresses</h2>
          <p>Manage your saved delivery addresses.</p>
        </div>

        <button
          className="address-add-button"
          onClick={openAddForm}
        >
          <Plus size={17} />
          Add New Address
        </button>
      </div>

      <div className="address-info-banner">
        <MapPin size={21} />
        <div>
          <strong>Your Delivery Locations</strong>
          <p>
            Save your addresses to make checkout faster
            and easier.
          </p>
        </div>
      </div>

      <div className="address-grid">

        {addresses.map(item => {
          const Icon = item.type === "Work" ? Briefcase : Home;

          return (
            <div className="address-card" key={item.id}>

              <div className="address-card-top">
                <div className="address-type">
                  <Icon size={19} />
                  <span>{item.type}</span>
                </div>

                {item.isDefault && (
                  <span className="address-default-badge">
                    <Star size={12} />
                    Default
                  </span>
                )}
              </div>

              <div className="address-card-details">
                <h3>{item.name}</h3>
                <p>{item.phone || "Phone number not added"}</p>

                <p className="address-full-text">
                  {item.address}, {item.city}, {item.state} - {item.pincode}
                </p>
              </div>

              <div className="address-card-actions">

                <button
                  className="address-edit-button"
                  onClick={() => openEditForm(item)}
                >
                  <Pencil size={15} />
                  Edit
                </button>

                <button
                  className="address-delete-button"
                  onClick={() => deleteAddress(item.id)}
                >
                  <Trash2 size={15} />
                  Delete
                </button>

                {!item.isDefault && (
                  <button
                    className="address-set-default"
                    onClick={() => setDefaultAddress(item.id)}
                  >
                    Set Default
                  </button>
                )}

              </div>

            </div>
          );
        })}

      </div>

      {showForm && (
        <div
          className="address-modal-overlay"
          onClick={() => setShowForm(false)}
        >
          <div
            className="address-modal"
            onClick={e => e.stopPropagation()}
          >

            <div className="address-modal-heading">
              <div>
                <h3>
                  {editingId ? "Edit Address" : "Add New Address"}
                </h3>
                <p>Enter your delivery information.</p>
              </div>

              <button
                type="button"
                onClick={() => setShowForm(false)}
                aria-label="Close address form"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSave}>

              <div className="address-form-grid">

                <div className="address-form-group">
                  <label>Address Type</label>
                  <select
                    name="type"
                    value={formData.type}
                    onChange={handleChange}
                  >
                    <option value="Home">Home</option>
                    <option value="Work">Work</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div className="address-form-group">
                  <label>Full Name</label>
                  <input
                    name="name"
                    value={formData.name}
                    onChange={handleChange}
                    placeholder="Enter full name"
                    required
                  />
                </div>

                <div className="address-form-group">
                  <label>Phone Number</label>
                  <input
                    name="phone"
                    type="tel"
                    value={formData.phone}
                    onChange={handleChange}
                    placeholder="Enter phone number"
                    pattern="[0-9]{10}"
                    title="Enter a valid 10-digit phone number"
                    required
                  />
                </div>

                <div className="address-form-group full">
                  <label>Street Address</label>
                  <textarea
                    name="address"
                    value={formData.address}
                    onChange={handleChange}
                    placeholder="House number, street, area"
                    required
                  />
                </div>

                <div className="address-form-group">
                  <label>City</label>
                  <input
                    name="city"
                    value={formData.city}
                    onChange={handleChange}
                    placeholder="Enter city"
                    required
                  />
                </div>

                <div className="address-form-group">
                  <label>State</label>
                  <input
                    name="state"
                    value={formData.state}
                    onChange={handleChange}
                    placeholder="Enter state"
                    required
                  />
                </div>

                <div className="address-form-group">
                  <label>PIN Code</label>
                  <input
                    name="pincode"
                    value={formData.pincode}
                    onChange={handleChange}
                    placeholder="6-digit PIN code"
                    pattern="[0-9]{6}"
                    title="Enter a valid 6-digit PIN code"
                    required
                  />
                </div>

              </div>

              <label className="address-default-checkbox">
                <input
                  type="checkbox"
                  checked={formData.isDefault}
                  onChange={e =>
                    setFormData({
                      ...formData,
                      isDefault: e.target.checked
                    })
                  }
                />
                Set as default delivery address
              </label>

              <div className="address-modal-actions">

                <button
                  type="button"
                  className="address-cancel-button"
                  onClick={() => setShowForm(false)}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="address-save-button"
                >
                  <Save size={16} />
                  {editingId ? "Update Address" : "Save Address"}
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

