import { useEffect, useState } from "react";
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
  ArrowRight,
  Building2,
} from "lucide-react";

import { updateProfile } from "../../services/accountService";
import { getApiErrorMessage } from "../../services/api";
import { isValidPhone, normalizePhone, PHONE_MESSAGE } from "../../utils/phone";

const toForm = (profile) => ({
  fullName: profile?.full_name || "",
  phone: profile?.phone || "",
  organisation: profile?.organisation || "",
});

const formatDate = (value) =>
  value
    ? new Date(value).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata",
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "—";

const ProfileSection = ({ profile, onProfileUpdated, onNavigate }) => {
  const [isEditing, setIsEditing] = useState(false);
  const [form, setForm] = useState(() => toForm(profile));
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState(null);

  // Keep the form in step with the loaded profile while not editing.
  useEffect(() => {
    if (!isEditing) setForm(toForm(profile));
  }, [profile, isEditing]);

  useEffect(() => {
    if (message?.type !== "success") return undefined;
    const timer = setTimeout(() => setMessage(null), 3500);
    return () => clearTimeout(timer);
  }, [message]);

  const displayName = profile?.full_name?.trim() || "Customer";

  const handleChange = (event) => {
    setForm((previous) => ({
      ...previous,
      [event.target.name]: event.target.value,
    }));
  };

  const cancelEdit = () => {
    setForm(toForm(profile));
    setIsEditing(false);
    setMessage(null);
  };

  const handleSave = async (event) => {
    event.preventDefault();
    if (isSaving) return;

    const fullName = form.fullName.trim();
    const phone = normalizePhone(form.phone);

    if (fullName.length < 2) {
      setMessage({ type: "error", text: "Full name must be at least 2 characters." });
      return;
    }

    if (!isValidPhone(phone)) {
      setMessage({ type: "error", text: phone ? PHONE_MESSAGE : "Please enter your phone number." });
      return;
    }

    setIsSaving(true);
    setMessage(null);

    try {
      const updated = await updateProfile({ fullName, phone, organisation: form.organisation.trim() });
      onProfileUpdated?.(updated);
      setIsEditing(false);
      setMessage({ type: "success", text: "Profile updated successfully." });
    } catch (error) {
      setMessage({
        type: "error",
        text: getApiErrorMessage(error, "Unable to update your profile."),
      });
    } finally {
      setIsSaving(false);
    }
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
            type="button"
            className="profile-edit-button"
            onClick={() => {
              setMessage(null);
              setIsEditing(true);
            }}
            disabled={!profile}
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
            {displayName.charAt(0).toUpperCase()}
          </div>

          <div className="profile-user-text">
            <h2>{displayName}</h2>
            <p>Customer Account</p>
          </div>
        </div>

        <form onSubmit={handleSave} className="profile-form" noValidate>

          <div className="profile-form-heading">
            <h3>Basic Information</h3>
            <span>Personal details</span>
          </div>

          <div className="profile-form-grid">

            <div className="profile-input-group profile-full-width">
              <label htmlFor="profile-full-name">Full Name</label>
              <div className="profile-input-wrapper">
                <UserRound size={17} />
                <input
                  id="profile-full-name"
                  type="text"
                  name="fullName"
                  value={form.fullName}
                  onChange={handleChange}
                  disabled={!isEditing || isSaving}
                  maxLength={100}
                  autoComplete="name"
                  required
                />
              </div>
            </div>

            <div className="profile-input-group">
              <label htmlFor="profile-email">Email Address</label>
              <div className="profile-input-wrapper">
                <Mail size={17} />
                <input
                  id="profile-email"
                  type="email"
                  value={profile?.email || ""}
                  disabled
                  readOnly
                  aria-describedby="profile-email-hint"
                />
              </div>
              <small id="profile-email-hint" className="profile-field-hint">
                Your login email cannot be changed here.
              </small>
            </div>

            <div className="profile-input-group">
              <label htmlFor="profile-phone">Phone Number</label>
              <div className="profile-input-wrapper">
                <Phone size={17} />
                <input
                  id="profile-phone"
                  type="tel"
                  name="phone"
                  value={form.phone}
                  onChange={handleChange}
                  disabled={!isEditing || isSaving}
                  placeholder="Enter phone number"
                  maxLength={20}
                  autoComplete="tel"
                  required
                />
              </div>
            </div>

            <div className="profile-input-group">
              <label htmlFor="profile-organisation">Organisation (optional)</label>
              <div className="profile-input-wrapper">
                <Building2 size={17} />
                <input
                  id="profile-organisation"
                  type="text"
                  name="organisation"
                  value={form.organisation}
                  onChange={handleChange}
                  disabled={!isEditing || isSaving}
                  placeholder={isEditing ? "Company, college or institution" : "Not added"}
                  maxLength={150}
                  autoComplete="organization"
                  aria-describedby="profile-organisation-hint"
                />
              </div>
              <small id="profile-organisation-hint" className="profile-field-hint">
                Printed on your bills.
              </small>
            </div>

            <div className="profile-input-group">
              <label htmlFor="profile-member-since">Member Since</label>
              <div className="profile-input-wrapper">
                <CalendarDays size={17} />
                <input
                  id="profile-member-since"
                  type="text"
                  value={formatDate(profile?.created_at)}
                  disabled
                  readOnly
                />
              </div>
            </div>

          </div>

          {message && (
            <p className={`account-notice ${message.type}`} role={message.type === "error" ? "alert" : "status"}>
              {message.text}
            </p>
          )}

          {isEditing && (
            <div className="profile-form-actions">
              <button
                type="button"
                className="profile-cancel-button"
                onClick={cancelEdit}
                disabled={isSaving}
              >
                <X size={16} />
                Cancel
              </button>

              <button
                type="submit"
                className="profile-save-button"
                disabled={isSaving}
              >
                <Save size={16} />
                {isSaving ? "Saving..." : "Save Changes"}
              </button>
            </div>
          )}

          <div className="profile-form-heading profile-address-heading">
            <h3>Address Information</h3>
            <span>Delivery locations</span>
          </div>

          <button
            type="button"
            className="profile-address-link"
            onClick={() => onNavigate?.("addresses")}
          >
            <MapPin size={17} />
            Manage your delivery addresses in My Addresses
            <ArrowRight size={16} />
          </button>

        </form>

      </div>

      <SecuritySection />

    </div>
  );
};

export default ProfileSection;
