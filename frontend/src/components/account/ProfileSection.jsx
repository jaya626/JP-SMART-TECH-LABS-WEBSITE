import { useState } from "react";
import SecuritySection from "./SecuritySection";
import {
  UserRound,
  Mail,
  Phone,
  MapPin,
  CalendarDays,
  Pencil,
  Save,
  X,
  Camera
} from "lucide-react";

const ProfileSection = () => {
  const [isEditing, setIsEditing] = useState(false);

  const [profile, setProfile] = useState({
    firstName: "Customer",
    lastName: "Name",
    email: "customer@example.com",
    phone: "",
    address: "",
    city: "",
    pincode: "",
  });

  const handleChange = (e) => {
    setProfile({
      ...profile,
      [e.target.name]: e.target.value,
    });
  };

  const handleSave = (e) => {
    e.preventDefault();
    setIsEditing(false);
    alert("Profile updated successfully!");
  };

  return (
    <div className="profile-section">

      <div className="profile-page-heading">
        <div>
          <h2>Personal Information</h2>
          <p>Manage your personal details and contact information.</p>
        </div>

        {!isEditing && (
          <button
            className="profile-edit-button"
            onClick={() => setIsEditing(true)}
          >
            <Pencil size={16} />
            Edit Profile
          </button>
        )}
      </div>

      <div className="profile-main-card">

        <div className="profile-cover"></div>

        <div className="profile-user-details">
          <div className="profile-user-avatar">
            {profile.firstName.charAt(0).toUpperCase()}
            <span className="profile-camera-icon">
              <Camera size={14} />
            </span>
          </div>

          <div className="profile-user-text">
            <h2>{profile.firstName} {profile.lastName}</h2>
            <p>Customer Account</p>
          </div>
        </div>

        <form onSubmit={handleSave} className="profile-form">

          <div className="profile-form-heading">
            <h3>Basic Information</h3>
            <span>Personal details</span>
          </div>

          <div className="profile-form-grid">

            <div className="profile-input-group">
              <label>First Name</label>
              <div className="profile-input-wrapper">
                <UserRound size={17} />
                <input
                  type="text"
                  name="firstName"
                  value={profile.firstName}
                  onChange={handleChange}
                  disabled={!isEditing}
                  required
                />
              </div>
            </div>

            <div className="profile-input-group">
              <label>Last Name</label>
              <div className="profile-input-wrapper">
                <UserRound size={17} />
                <input
                  type="text"
                  name="lastName"
                  value={profile.lastName}
                  onChange={handleChange}
                  disabled={!isEditing}
                />
              </div>
            </div>

            <div className="profile-input-group">
              <label>Email Address</label>
              <div className="profile-input-wrapper">
                <Mail size={17} />
                <input
                  type="email"
                  name="email"
                  value={profile.email}
                  onChange={handleChange}
                  disabled={!isEditing}
                  required
                />
              </div>
            </div>

            <div className="profile-input-group">
              <label>Phone Number</label>
              <div className="profile-input-wrapper">
                <Phone size={17} />
                <input
                  type="tel"
                  name="phone"
                  value={profile.phone}
                  onChange={handleChange}
                  disabled={!isEditing}
                  placeholder="Enter phone number"
                />
              </div>
            </div>

          </div>

          <div className="profile-form-heading profile-address-heading">
            <h3>Address Information</h3>
            <span>Delivery location</span>
          </div>

          <div className="profile-form-grid">

            <div className="profile-input-group profile-full-width">
              <label>Street Address</label>
              <div className="profile-input-wrapper">
                <MapPin size={17} />
                <input
                  type="text"
                  name="address"
                  value={profile.address}
                  onChange={handleChange}
                  disabled={!isEditing}
                  placeholder="Enter your street address"
                />
              </div>
            </div>

            <div className="profile-input-group">
              <label>City</label>
              <div className="profile-input-wrapper">
                <MapPin size={17} />
                <input
                  type="text"
                  name="city"
                  value={profile.city}
                  onChange={handleChange}
                  disabled={!isEditing}
                  placeholder="Enter city"
                />
              </div>
            </div>

            <div className="profile-input-group">
              <label>PIN Code</label>
              <div className="profile-input-wrapper">
                <CalendarDays size={17} />
                <input
                  type="text"
                  name="pincode"
                  value={profile.pincode}
                  onChange={handleChange}
                  disabled={!isEditing}
                  placeholder="Enter PIN code"
                />
              </div>
            </div>

          </div>

          {isEditing && (
            <div className="profile-form-actions">
              <button
                type="button"
                className="profile-cancel-button"
                onClick={() => setIsEditing(false)}
              >
                <X size={16} />
                Cancel
              </button>

              <button
                type="submit"
                className="profile-save-button"
              >
                <Save size={16} />
                Save Changes
              </button>
            </div>
          )}

        </form>

      </div>

      <SecuritySection />

    </div>
  );
};

export default ProfileSection;


