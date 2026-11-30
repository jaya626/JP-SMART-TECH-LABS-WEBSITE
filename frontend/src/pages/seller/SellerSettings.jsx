
import { useState } from "react";
import {
  UserRound,
  Building2,
  Landmark,
  ShieldCheck,
  Bell,
  Store,
  Camera,
  Save,
  Eye,
  EyeOff,
  CheckCircle,
  Mail,
  Phone,
  MapPin,
  LockKeyhole,
  Globe,
  Upload,
} from "lucide-react";

import "../../styles/seller/seller-settings.css";

const initialProfile = {
  fullName: "JP Smart Tech Labs",
  email: "jpsmarttechlabs@gmail.com",
  phone: "+91 8600635597",
  designation: "Store Owner",
  bio: "3D printing, prototyping and customized manufacturing solutions.",
};

const initialBusiness = {
  businessName: "JP SMART TECH LABS",
  businessType: "3D Printing & Prototyping",
  gstin: "",
  pan: "",
  website: "",
  address: "Coimbatore",
  city: "Coimbatore",
  state: "Tamil Nadu",
  pincode: "",
  country: "India",
};

const initialBank = {
  accountHolder: "JP SMART TECH LABS",
  bankName: "",
  accountNumber: "",
  confirmAccountNumber: "",
  ifsc: "",
  accountType: "Current Account",
};

const initialNotifications = {
  newOrders: true,
  paymentUpdates: true,
  orderUpdates: true,
  customerEnquiries: true,
  lowStock: true,
  promotionalEmails: false,
  weeklyReports: true,
};

const initialStore = {
  storeName: "JP SMART TECH LABS",
  storeDescription:
    "Your destination for quality 3D printing, materials and customized prototypes.",
  storeUrl: "",
  currency: "INR",
  language: "English",
  shippingProcessing: "2-3 business days",
  returnPolicy: "7 days",
  storeVisibility: true,
  acceptOrders: true,
};

const settingTabs = [
  { id: "profile", label: "Profile Information", icon: UserRound },
  { id: "business", label: "Business Information", icon: Building2 },
  { id: "bank", label: "Bank & Payout Details", icon: Landmark },
  { id: "security", label: "Security Settings", icon: ShieldCheck },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "store", label: "Store Preferences", icon: Store },
];

function SellerSettings() {
  const [activeTab, setActiveTab] = useState("profile");

  const [profile, setProfile] = useState(initialProfile);
  const [business, setBusiness] = useState(initialBusiness);
  const [bank, setBank] = useState(initialBank);
  const [notifications, setNotifications] = useState(initialNotifications);
  const [store, setStore] = useState(initialStore);

  const [profileImage, setProfileImage] = useState("");
  const [showAccountNumber, setShowAccountNumber] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);

  const updateField = (setter, field, value) => {
    setter((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  const showNotice = (message) => {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 3000);
  };

  const handleSave = () => {
    setSaving(true);

    window.setTimeout(() => {
      setSaving(false);
      showNotice("Settings saved in this demo session.");
    }, 500);
  };

  const handleProfileImage = (event) => {
    const file = event.target.files?.[0];

    if (!file) return;

    if (!file.type.startsWith("image/")) {
      showNotice("Please select a valid image.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      showNotice("Image size must be below 5MB.");
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      setProfileImage(reader.result);
      showNotice("Profile photo preview updated.");
    };

    reader.readAsDataURL(file);
  };

  const handlePasswordUpdate = () => {
    if (!currentPassword || !newPassword || !confirmPassword) {
      showNotice("Please complete all password fields.");
      return;
    }

    if (newPassword.length < 8) {
      showNotice("New password must contain at least 8 characters.");
      return;
    }

    if (newPassword !== confirmPassword) {
      showNotice("New password and confirmation do not match.");
      return;
    }

    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");

    showNotice("Demo password validation completed. Backend required to update it.");
  };

  const handleBankSave = () => {
    if (
      bank.accountNumber &&
      bank.confirmAccountNumber &&
      bank.accountNumber !== bank.confirmAccountNumber
    ) {
      showNotice("Bank account numbers do not match.");
      return;
    }

    if (
      bank.accountNumber &&
      bank.accountNumber.length < 9
    ) {
      showNotice("Please enter a valid account number.");
      return;
    }

    handleSave();
  };

  const renderInput = (
    label,
    value,
    onChange,
    placeholder = "",
    type = "text",
    required = false
  ) => (
    <div className="settings-field">
      <label>
        {label}
        {required && <span className="settings-required"> *</span>}
      </label>
      <input
        type={type}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );

  const renderSelect = (label, value, onChange, options) => (
    <div className="settings-field">
      <label>{label}</label>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </div>
  );

  const renderTextarea = (label, value, onChange, placeholder = "") => (
    <div className="settings-field full-width">
      <label>{label}</label>
      <textarea
        rows={4}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );

  const renderToggle = (title, description, checked, onChange) => (
    <div className="settings-toggle-row">
      <div className="settings-toggle-info">
        <strong>{title}</strong>
        <p>{description}</p>
      </div>

      <button
        type="button"
        className={`settings-switch ${checked ? "active" : ""}`}
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
      >
        <span />
      </button>
    </div>
  );

  const renderPasswordInput = (label, value, onChange) => (
    <div className="settings-field">
      <label>{label}</label>
      <div className="settings-password-input">
        <input
          type={showPassword ? "text" : "password"}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Enter password"
        />
        <button
          type="button"
          onClick={() => setShowPassword((previous) => !previous)}
          aria-label={showPassword ? "Hide password" : "Show password"}
        >
          {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      </div>
    </div>
  );

  const activeTabDetails = settingTabs.find(
    (tab) => tab.id === activeTab
  );

  return (
    <div className="seller-settings-page">
      <div className="settings-page-header">
        <div>
          <span className="settings-eyebrow">ACCOUNT MANAGEMENT</span>
          <h1>Account Settings</h1>
          <p>
            Manage your seller profile, business information and preferences.
          </p>
        </div>

        <div className="settings-header-status">
          <span />
          Seller Account
        </div>
      </div>

      <div className="settings-demo-notice">
        <ShieldCheck size={17} />
        <span>
          Settings are currently stored in frontend state only. Secure account
          updates and permanent storage will be enabled during backend
          integration.
        </span>
      </div>

      <div className="settings-layout">
        <aside className="settings-sidebar">
          <div className="settings-sidebar-profile">
            <div className="settings-avatar">
              {profileImage ? (
                <img src={profileImage} alt="Seller profile" />
              ) : (
                <span>JP</span>
              )}

              <label
                htmlFor="settings-profile-upload"
                className="settings-avatar-camera"
                title="Upload profile photo"
              >
                <Camera size={13} />
              </label>

              <input
                id="settings-profile-upload"
                type="file"
                accept="image/*"
                hidden
                onChange={handleProfileImage}
              />
            </div>

            <h3>{profile.fullName || "Seller Name"}</h3>
            <p>{profile.designation}</p>
            <span className="settings-account-badge">
              <CheckCircle size={11} />
              Seller Account
            </span>
          </div>

          <div className="settings-sidebar-divider" />

          <span className="settings-sidebar-heading">SETTINGS MENU</span>

          <nav className="settings-navigation">
            {settingTabs.map((tab) => {
              const Icon = tab.icon;

              return (
                <button
                  type="button"
                  key={tab.id}
                  className={
                    activeTab === tab.id ? "active" : ""
                  }
                  onClick={() => setActiveTab(tab.id)}
                >
                  <Icon size={17} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="settings-sidebar-help">
            <div>
              <ShieldCheck size={19} />
            </div>
            <strong>Need assistance?</strong>
            <p>Contact our support team for account-related help.</p>
            <a href="mailto:jpsmarttechlabs@gmail.com">
              Contact Support
            </a>
          </div>
        </aside>

        <main className="settings-main-panel">
          <div className="settings-panel-header">
            <div className="settings-panel-title-icon">
              {activeTabDetails && (
                <activeTabDetails.icon size={21} />
              )}
            </div>

            <div>
              <h2>{activeTabDetails?.label}</h2>
              <p>Update and manage your account preferences.</p>
            </div>
          </div>

          {activeTab === "profile" && (
            <div className="settings-section">
              <div className="settings-section-heading">
                <h3>Personal Information</h3>
                <p>Manage your seller account contact information.</p>
              </div>

              <div className="settings-profile-upload">
                <div className="settings-large-avatar">
                  {profileImage ? (
                    <img src={profileImage} alt="Profile preview" />
                  ) : (
                    <span>JP</span>
                  )}
                </div>

                <div>
                  <strong>Profile Picture</strong>
                  <p>JPG, PNG or WEBP. Maximum file size 5MB.</p>
                  <label
                    htmlFor="settings-profile-upload"
                    className="settings-upload-btn"
                  >
                    <Upload size={14} />
                    Upload Photo
                  </label>
                </div>
              </div>

              <div className="settings-form-grid">
                {renderInput(
                  "Full Name / Display Name",
                  profile.fullName,
                  (value) => updateField(setProfile, "fullName", value),
                  "Enter your name",
                  "text",
                  true
                )}

                {renderInput(
                  "Designation",
                  profile.designation,
                  (value) => updateField(setProfile, "designation", value),
                  "Store Owner"
                )}

                {renderInput(
                  "Email Address",
                  profile.email,
                  (value) => updateField(setProfile, "email", value),
                  "Enter email",
                  "email",
                  true
                )}

                {renderInput(
                  "Phone Number",
                  profile.phone,
                  (value) => updateField(setProfile, "phone", value),
                  "Enter phone number",
                  "tel"
                )}

                {renderTextarea(
                  "About / Bio",
                  profile.bio,
                  (value) => updateField(setProfile, "bio", value),
                  "Tell customers about your business."
                )}
              </div>
            </div>
          )}

          {activeTab === "business" && (
            <div className="settings-section">
              <div className="settings-section-heading">
                <h3>Business Details</h3>
                <p>
                  Maintain the official information associated with your
                  business.
                </p>
              </div>

              <div className="settings-form-grid">
                {renderInput(
                  "Business / Company Name",
                  business.businessName,
                  (value) => updateField(setBusiness, "businessName", value),
                  "Company name",
                  "text",
                  true
                )}

                {renderSelect(
                  "Business Type",
                  business.businessType,
                  (value) => updateField(setBusiness, "businessType", value),
                  [
                    "3D Printing & Prototyping",
                    "Manufacturing",
                    "Retail",
                    "Other",
                  ]
                )}

                {renderInput(
                  "GSTIN",
                  business.gstin,
                  (value) => updateField(setBusiness, "gstin", value),
                  "Enter GSTIN"
                )}

                {renderInput(
                  "PAN Number",
                  business.pan,
                  (value) => updateField(setBusiness, "pan", value),
                  "Enter PAN number"
                )}

                {renderInput(
                  "Business Website",
                  business.website,
                  (value) => updateField(setBusiness, "website", value),
                  "https://example.com",
                  "url"
                )}

                {renderInput(
                  "Country",
                  business.country,
                  (value) => updateField(setBusiness, "country", value)
                )}

                {renderInput(
                  "City",
                  business.city,
                  (value) => updateField(setBusiness, "city", value)
                )}

                {renderInput(
                  "State",
                  business.state,
                  (value) => updateField(setBusiness, "state", value)
                )}

                {renderInput(
                  "PIN Code",
                  business.pincode,
                  (value) => updateField(setBusiness, "pincode", value),
                  "Enter PIN code"
                )}

                {renderTextarea(
                  "Registered Business Address",
                  business.address,
                  (value) => updateField(setBusiness, "address", value),
                  "Enter complete business address"
                )}
              </div>
            </div>
          )}

          {activeTab === "bank" && (
            <div className="settings-section">
              <div className="settings-section-heading">
                <h3>Bank Account Details</h3>
                <p>
                  Configure the bank account intended for seller settlements.
                </p>
              </div>

              <div className="settings-security-info">
                <LockKeyhole size={17} />
                <span>
                  Bank details are sensitive. This demo does not transmit or
                  securely store account information.
                </span>
              </div>

              <div className="settings-form-grid">
                {renderInput(
                  "Account Holder Name",
                  bank.accountHolder,
                  (value) => updateField(setBank, "accountHolder", value),
                  "Account holder name"
                )}

                {renderInput(
                  "Bank Name",
                  bank.bankName,
                  (value) => updateField(setBank, "bankName", value),
                  "Enter bank name"
                )}

                <div className="settings-field">
                  <label>Account Number</label>
                  <div className="settings-password-input">
                    <input
                      type={showAccountNumber ? "text" : "password"}
                      value={bank.accountNumber}
                      placeholder="Enter account number"
                      onChange={(event) =>
                        updateField(
                          setBank,
                          "accountNumber",
                          event.target.value
                        )
                      }
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setShowAccountNumber((previous) => !previous)
                      }
                    >
                      {showAccountNumber ? (
                        <EyeOff size={17} />
                      ) : (
                        <Eye size={17} />
                      )}
                    </button>
                  </div>
                </div>

                {renderInput(
                  "Confirm Account Number",
                  bank.confirmAccountNumber,
                  (value) =>
                    updateField(setBank, "confirmAccountNumber", value),
                  "Re-enter account number",
                  "password"
                )}

                {renderInput(
                  "IFSC Code",
                  bank.ifsc,
                  (value) => updateField(setBank, "ifsc", value),
                  "Enter IFSC code"
                )}

                {renderSelect(
                  "Account Type",
                  bank.accountType,
                  (value) => updateField(setBank, "accountType", value),
                  ["Current Account", "Savings Account"]
                )}
              </div>

              <div className="settings-note-card">
                <Landmark size={19} />
                <div>
                  <strong>Razorpay Settlement Configuration</strong>
                  <p>
                    Actual payout account verification and settlement
                    configuration must be completed securely through your
                    payment provider and backend.
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeTab === "security" && (
            <div className="settings-section">
              <div className="settings-section-heading">
                <h3>Password & Account Security</h3>
                <p>Manage access to your seller account.</p>
              </div>

              <div className="settings-security-card">
                <div className="settings-security-card-icon">
                  <LockKeyhole size={21} />
                </div>
                <div>
                  <strong>Change Password</strong>
                  <p>
                    Choose a strong password with at least 8 characters.
                  </p>
                </div>
              </div>

              <div className="settings-password-form">
                {renderPasswordInput(
                  "Current Password",
                  currentPassword,
                  setCurrentPassword
                )}

                {renderPasswordInput(
                  "New Password",
                  newPassword,
                  setNewPassword
                )}

                {renderPasswordInput(
                  "Confirm New Password",
                  confirmPassword,
                  setConfirmPassword
                )}
              </div>

              <button
                type="button"
                className="settings-secondary-action"
                onClick={handlePasswordUpdate}
              >
                <ShieldCheck size={15} />
                Update Password
              </button>

              <div className="settings-section-divider" />

              <div className="settings-section-heading">
                <h3>Additional Security</h3>
                <p>
                  More account protection features for the connected account.
                </p>
              </div>

              {renderToggle(
                "Two-Factor Authentication",
                "Add an additional verification step during login. Backend setup required.",
                false,
                () => showNotice("Two-factor authentication is not configured yet.")
              )}

              {renderToggle(
                "Login Alerts",
                "Receive alerts when a new device accesses your account.",
                true,
                () => showNotice("Login alert preference is a demo setting.")
              )}

              <div className="settings-note-card">
                <ShieldCheck size={19} />
                <div>
                  <strong>Secure Authentication</strong>
                  <p>
                    Password changes, session management and two-factor
                    authentication will be connected to the authentication
                    backend.
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeTab === "notifications" && (
            <div className="settings-section">
              <div className="settings-section-heading">
                <h3>Notification Preferences</h3>
                <p>
                  Choose which updates you want to receive for your seller
                  account.
                </p>
              </div>

              <div className="settings-notification-group">
                <div className="settings-notification-heading">
                  <Mail size={17} />
                  <strong>Business Notifications</strong>
                </div>

                {renderToggle(
                  "New Orders",
                  "Get notified when a customer places a new order.",
                  notifications.newOrders,
                  (value) =>
                    updateField(setNotifications, "newOrders", value)
                )}

                {renderToggle(
                  "Payment Updates",
                  "Receive payment success, pending and failure updates.",
                  notifications.paymentUpdates,
                  (value) =>
                    updateField(setNotifications, "paymentUpdates", value)
                )}

                {renderToggle(
                  "Order Status Updates",
                  "Get updates when an order changes its status.",
                  notifications.orderUpdates,
                  (value) =>
                    updateField(setNotifications, "orderUpdates", value)
                )}

                {renderToggle(
                  "Customer Enquiries",
                  "Receive alerts for new Contact Us enquiries.",
                  notifications.customerEnquiries,
                  (value) =>
                    updateField(setNotifications, "customerEnquiries", value)
                )}

                {renderToggle(
                  "Low Stock Alerts",
                  "Get notified when product inventory reaches its threshold.",
                  notifications.lowStock,
                  (value) =>
                    updateField(setNotifications, "lowStock", value)
                )}
              </div>

              <div className="settings-section-divider" />

              <div className="settings-notification-group">
                <div className="settings-notification-heading">
                  <Bell size={17} />
                  <strong>Reports & Marketing</strong>
                </div>

                {renderToggle(
                  "Weekly Business Reports",
                  "Receive weekly sales and performance summaries.",
                  notifications.weeklyReports,
                  (value) =>
                    updateField(setNotifications, "weeklyReports", value)
                )}

                {renderToggle(
                  "Promotional Emails",
                  "Receive product updates and promotional announcements.",
                  notifications.promotionalEmails,
                  (value) =>
                    updateField(
                      setNotifications,
                      "promotionalEmails",
                      value
                    )
                )}
              </div>
            </div>
          )}

          {activeTab === "store" && (
            <div className="settings-section">
              <div className="settings-section-heading">
                <h3>Store Configuration</h3>
                <p>
                  Customize how your store appears and operates.
                </p>
              </div>

              <div className="settings-form-grid">
                {renderInput(
                  "Store Name",
                  store.storeName,
                  (value) => updateField(setStore, "storeName", value),
                  "Enter store name"
                )}

                {renderInput(
                  "Store URL",
                  store.storeUrl,
                  (value) => updateField(setStore, "storeUrl", value),
                  "Your store URL",
                  "url"
                )}

                {renderSelect(
                  "Currency",
                  store.currency,
                  (value) => updateField(setStore, "currency", value),
                  ["INR", "USD"]
                )}

                {renderSelect(
                  "Language",
                  store.language,
                  (value) => updateField(setStore, "language", value),
                  ["English", "Tamil", "Hindi"]
                )}

                {renderSelect(
                  "Order Processing Time",
                  store.shippingProcessing,
                  (value) =>
                    updateField(setStore, "shippingProcessing", value),
                  [
                    "1-2 business days",
                    "2-3 business days",
                    "3-5 business days",
                    "5-7 business days",
                  ]
                )}

                {renderSelect(
                  "Return Policy",
                  store.returnPolicy,
                  (value) => updateField(setStore, "returnPolicy", value),
                  ["No returns", "3 days", "7 days", "14 days", "30 days"]
                )}

                {renderTextarea(
                  "Store Description",
                  store.storeDescription,
                  (value) =>
                    updateField(setStore, "storeDescription", value),
                  "Describe your store and products."
                )}
              </div>

              <div className="settings-section-divider" />

              <div className="settings-section-heading">
                <h3>Store Availability</h3>
                <p>Control the visibility and order acceptance of your store.</p>
              </div>

              {renderToggle(
                "Store Visibility",
                "Allow customers to view your store and products.",
                store.storeVisibility,
                (value) =>
                  updateField(setStore, "storeVisibility", value)
              )}

              {renderToggle(
                "Accept New Orders",
                "Allow customers to place new orders.",
                store.acceptOrders,
                (value) => updateField(setStore, "acceptOrders", value)
              )}
            </div>
          )}

          <div className="settings-save-footer">
            <span>Remember to save your changes.</span>
            <button
              type="button"
              onClick={
                activeTab === "bank" ? handleBankSave : handleSave
              }
              disabled={saving}
            >
              <Save size={16} />
              {saving ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </main>
      </div>

      {notice && (
        <div className="settings-toast">
          <CheckCircle size={16} />
          {notice}
        </div>
      )}
    </div>
  );
}

export default SellerSettings;
