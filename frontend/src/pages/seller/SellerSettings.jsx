import { useCallback, useEffect, useState } from "react";
import {
  UserRound,
  Building2,
  Landmark,
  ShieldCheck,
  Bell,
  Store,
  Save,
  Eye,
  EyeOff,
  CheckCircle,
  Mail,
  LockKeyhole,
  AlertCircle,
} from "lucide-react";

import "../../styles/seller/seller-settings.css";
import {
  getSellerProfile,
  updateSellerProfile,
  getStoreSettings,
  saveStoreSetting,
} from "../../services/sellerService";
import { changePassword } from "../../services/authService";
import { getApiErrorMessage } from "../../services/api";
import { SellerError, SellerLoading } from "../../components/seller/SellerState";

const emptyBank = {
  accountHolder: "",
  bankName: "",
  accountNumber: "",
  confirmAccountNumber: "",
  ifsc: "",
  accountType: "Current Account",
  accountNumberMasked: "",
  hasAccountNumber: false,
};

const settingTabs = [
  { id: "profile", label: "Profile Information", icon: UserRound },
  { id: "business", label: "Business Information", icon: Building2 },
  { id: "bank", label: "Bank & Payout Details", icon: Landmark },
  { id: "security", label: "Security Settings", icon: ShieldCheck },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "store", label: "Store Preferences", icon: Store },
];

// Settings values without the bookkeeping field the API adds.
const withoutMeta = (value) => {
  const { updatedAt, ...rest } = value || {};
  void updatedAt;
  return rest;
};

const initialsOf = (name) =>
  String(name || "JP")
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

function SellerSettings() {
  const [activeTab, setActiveTab] = useState("profile");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [profile, setProfile] = useState({ fullName: "", email: "", phone: "", designation: "", bio: "" });
  const [business, setBusiness] = useState({});
  const [bank, setBank] = useState(emptyBank);
  const [notifications, setNotifications] = useState({});
  const [store, setStore] = useState({});

  const [showAccountNumber, setShowAccountNumber] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [notice, setNotice] = useState(null);
  const [saving, setSaving] = useState(false);

  const loadPage = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const [account, settings] = await Promise.all([getSellerProfile(), getStoreSettings()]);
      const owner = withoutMeta(settings.owner_profile);

      setProfile({
        fullName: account.full_name || "",
        email: account.email || "",
        phone: account.phone || "",
        designation: owner.designation || "",
        bio: owner.bio || "",
      });
      setBusiness(withoutMeta(settings.business));
      setBank({ ...emptyBank, ...withoutMeta(settings.bank), accountNumber: "", confirmAccountNumber: "" });
      setNotifications(withoutMeta(settings.notifications));
      setStore(withoutMeta(settings.store_profile));
    } catch (error) {
      setLoadError(getApiErrorMessage(error, "Unable to load your settings."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPage();
  }, [loadPage]);

  const updateField = (setter, field, value) => {
    setter((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  const showNotice = (message, type = "success") => {
    setNotice({ text: message, type });
    window.setTimeout(() => setNotice(null), type === "error" ? 6000 : 3500);
  };

  const saveProfile = async () => {
    if (profile.fullName.trim().length < 2) {
      throw new Error("Please enter your name (at least 2 characters).");
    }

    const saved = await updateSellerProfile({
      fullName: profile.fullName.trim(),
      phone: profile.phone.trim(),
    });

    await saveStoreSetting("owner_profile", {
      designation: profile.designation,
      bio: profile.bio,
    });

    setProfile((previous) => ({ ...previous, fullName: saved.full_name, phone: saved.phone || "" }));
    // Let the navbar and sidebar pick up the new name.
    window.dispatchEvent(new CustomEvent("jp-seller-profile-updated", { detail: saved }));
  };

  const saveBank = async () => {
    const accountNumber = bank.accountNumber.replace(/\s/g, "");
    const confirmNumber = bank.confirmAccountNumber.replace(/\s/g, "");

    if (accountNumber && accountNumber !== confirmNumber) {
      throw new Error("Bank account numbers do not match.");
    }

    if (accountNumber && !/^[0-9]{9,18}$/.test(accountNumber)) {
      throw new Error("Please enter a valid account number (9 to 18 digits).");
    }

    const saved = await saveStoreSetting("bank", {
      accountHolder: bank.accountHolder,
      bankName: bank.bankName,
      accountNumber,
      confirmAccountNumber: confirmNumber,
      ifsc: bank.ifsc,
      accountType: bank.accountType,
    });

    setBank({ ...emptyBank, ...withoutMeta(saved), accountNumber: "", confirmAccountNumber: "" });
  };

  const handleSave = async () => {
    setSaving(true);

    try {
      if (activeTab === "profile") await saveProfile();
      if (activeTab === "business") setBusiness(withoutMeta(await saveStoreSetting("business", business)));
      if (activeTab === "bank") await saveBank();
      if (activeTab === "notifications") {
        setNotifications(withoutMeta(await saveStoreSetting("notifications", notifications)));
      }
      if (activeTab === "store") setStore(withoutMeta(await saveStoreSetting("store_profile", store)));

      showNotice("Settings saved.");
    } catch (error) {
      showNotice(getApiErrorMessage(error, "Unable to save your settings."), "error");
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordUpdate = async () => {
    if (!currentPassword || !newPassword || !confirmPassword) {
      showNotice("Please complete all password fields.", "error");
      return;
    }

    if (newPassword.length < 8) {
      showNotice("New password must contain at least 8 characters.", "error");
      return;
    }

    if (newPassword !== confirmPassword) {
      showNotice("New password and confirmation do not match.", "error");
      return;
    }

    setSaving(true);
    try {
      const message = await changePassword({ currentPassword, newPassword, confirmPassword });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      showNotice(message || "Password updated.");
    } catch (error) {
      showNotice(getApiErrorMessage(error, "Unable to update the password."), "error");
    } finally {
      setSaving(false);
    }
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

  if (loading) {
    return (
      <div className="seller-settings-page">
        <SellerLoading label="Loading your settings..." />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="seller-settings-page">
        <SellerError message={loadError} onRetry={loadPage} />
      </div>
    );
  }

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
          Each tab is saved separately. Press Save Changes before switching
          tabs.
        </span>
      </div>

      <div className="settings-layout">
        <aside className="settings-sidebar">
          <div className="settings-sidebar-profile">
            <div className="settings-avatar">
              <span>{initialsOf(profile.fullName)}</span>
            </div>

            <h3>{profile.fullName || "Seller Name"}</h3>
            <p>{profile.designation || profile.email}</p>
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
                  <span>{initialsOf(profile.fullName)}</span>
                </div>

                <div>
                  <strong>{profile.fullName || "Seller"}</strong>
                  <p>Signed in as {profile.email}</p>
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

                <div className="settings-field">
                  <label>Email Address</label>
                  <input type="email" value={profile.email} readOnly disabled />
                  <small className="settings-field-hint">
                    Your login email. Contact support to change it.
                  </small>
                </div>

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

                <div className="settings-field">
                  <label htmlFor="business-gst-rate">GST included in prices (for invoices)</label>
                  <select
                    id="business-gst-rate"
                    value={String(business.gstRate ?? 0)}
                    onChange={(event) => updateField(setBusiness, "gstRate", Number(event.target.value))}
                  >
                    <option value="0">Not shown on invoices</option>
                    <option value="5">5%</option>
                    <option value="12">12%</option>
                    <option value="18">18%</option>
                    <option value="28">28%</option>
                  </select>
                </div>

                {renderInput(
                  "Default HSN code (invoices)",
                  business.defaultHsn || "",
                  (value) => updateField(setBusiness, "defaultHsn", value.replace(/\D/g, "").slice(0, 8)),
                  "e.g. 3926"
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
                  {bank.hasAccountNumber
                    ? `Saved account: ${bank.accountNumberMasked}. Leave the account number blank to keep it.`
                    : "Only staff accounts can see these details. The full account number is never shown again after saving."}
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
                      placeholder={bank.hasAccountNumber ? `Saved: ${bank.accountNumberMasked}` : "Enter account number"}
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
                    These details are for your records and invoices. Razorpay
                    pays out to the bank account verified in your Razorpay
                    dashboard, so keep both the same.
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
                disabled={saving}
              >
                <ShieldCheck size={15} />
                {saving ? "Updating..." : "Update Password"}
              </button>

              <div className="settings-note-card">
                <ShieldCheck size={19} />
                <div>
                  <strong>Secure Authentication</strong>
                  <p>
                    After changing your password, other devices stay signed in
                    until their session expires. Log out and back in on shared
                    devices.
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
                  account. Your choices are saved now; email alerts start once
                  email delivery is set up for the store.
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
                <p>
                  Control the visibility and order acceptance of your store.
                  These switches take effect when online checkout goes live.
                </p>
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

          {activeTab !== "security" && (
            <div className="settings-save-footer">
              <span>Saves the {activeTabDetails?.label.toLowerCase()} tab.</span>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
              >
                <Save size={16} />
                {saving ? "Saving..." : "Save Changes"}
              </button>
            </div>
          )}
        </main>
      </div>

      {notice && (
        <div className={`settings-toast ${notice.type === "error" ? "error" : ""}`} role="status">
          {notice.type === "error" ? <AlertCircle size={16} /> : <CheckCircle size={16} />}
          {notice.text}
        </div>
      )}
    </div>
  );
}

export default SellerSettings;
