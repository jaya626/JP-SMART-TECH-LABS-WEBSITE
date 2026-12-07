import { useState } from "react";
import {
  ShieldCheck,
  LockKeyhole,
  Eye,
  EyeOff,
  CheckCircle,
  KeyRound,
  AlertCircle
} from "lucide-react";

import { changePassword } from "../../services/authService";
import { getApiErrorMessage } from "../../services/api";

const SecuritySection = () => {
  const [showPassword, setShowPassword] = useState({
    current: false,
    new: false,
    confirm: false
  });

  const [passwords, setPasswords] = useState({
    current: "",
    new: "",
    confirm: ""
  });

  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("error");
  const [isSaving, setIsSaving] = useState(false);

  const toggleVisibility = (field) => {
    setShowPassword(previous => ({
      ...previous,
      [field]: !previous[field]
    }));
  };

  const handleChange = (e) => {
    setPasswords(previous => ({
      ...previous,
      [e.target.name]: e.target.value
    }));

    setMessage("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (isSaving) return;

    setMessageType("error");

    if (!passwords.current) {
      setMessage("Enter your current password.");
      return;
    }

    if (passwords.new.length < 8) {
      setMessage("New password must contain at least 8 characters.");
      return;
    }

    if (!/[A-Z]/.test(passwords.new)) {
      setMessage("Include at least one uppercase letter.");
      return;
    }

    if (!/[0-9]/.test(passwords.new)) {
      setMessage("Include at least one number.");
      return;
    }

    if (passwords.new === passwords.current) {
      setMessage("New password must be different from your current password.");
      return;
    }

    if (passwords.new !== passwords.confirm) {
      setMessage("New password and confirmation do not match.");
      return;
    }

    setIsSaving(true);
    setMessage("");

    try {
      const result = await changePassword({
        currentPassword: passwords.current,
        newPassword: passwords.new,
        confirmPassword: passwords.confirm,
      });

      setPasswords({ current: "", new: "", confirm: "" });
      setMessageType("success");
      setMessage(result || "Password changed successfully.");
    } catch (error) {
      setMessageType("error");
      setMessage(getApiErrorMessage(error, "Unable to change your password."));
    } finally {
      setIsSaving(false);
    }
  };

  const passwordChecks = [
    {
      label: "At least 8 characters",
      valid: passwords.new.length >= 8
    },
    {
      label: "At least one uppercase letter",
      valid: /[A-Z]/.test(passwords.new)
    },
    {
      label: "At least one number",
      valid: /[0-9]/.test(passwords.new)
    }
  ];

  const renderPasswordField = (label, name, placeholder) => (
    <div className="security-input-group">
      <label>{label}</label>

      <div className="security-input-wrapper">
        <LockKeyhole size={17} />

        <input
          type={showPassword[name] ? "text" : "password"}
          name={name}
          value={passwords[name]}
          onChange={handleChange}
          placeholder={placeholder}
          autoComplete={name === "current" ? "current-password" : "new-password"}
          disabled={isSaving}
          required
        />

        <button
          type="button"
          onClick={() => toggleVisibility(name)}
          aria-label={showPassword[name] ? "Hide password" : "Show password"}
        >
          {showPassword[name]
            ? <EyeOff size={18} />
            : <Eye size={18} />
          }
        </button>
      </div>
    </div>
  );

  return (
    <div className="security-section">

      <div className="security-page-heading">
        <div>
          <h2>Account Security</h2>
          <p>Protect your account and manage your password.</p>
        </div>

        <div className="security-heading-icon">
          <ShieldCheck size={24} />
        </div>
      </div>

      <div className="security-info-banner">
        <ShieldCheck size={23} />

        <div>
          <strong>Keep Your Account Secure</strong>
          <p>
            Use a strong password that you do not use
            on other websites.
          </p>
        </div>
      </div>

      <div className="security-main-card">

        <div className="security-card-heading">
          <div className="security-card-icon">
            <KeyRound size={21} />
          </div>

          <div>
            <h3>Change Password</h3>
            <p>Update your account password regularly.</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} noValidate>

          {renderPasswordField(
            "Current Password",
            "current",
            "Enter your current password"
          )}

          {renderPasswordField(
            "New Password",
            "new",
            "Enter your new password"
          )}

          <div className="security-password-checks">
            <span>Password requirements</span>

            {passwordChecks.map((check, index) => (
              <div key={index}>
                <CheckCircle
                  size={15}
                  color={check.valid ? "#24965A" : "#B9AABA"}
                />
                <span className={check.valid ? "valid" : ""}>
                  {check.label}
                </span>
              </div>
            ))}
          </div>

          {renderPasswordField(
            "Confirm New Password",
            "confirm",
            "Re-enter your new password"
          )}

          {message && (
            <div
              className={`security-message ${messageType}`}
              role={messageType === "error" ? "alert" : "status"}
            >
              {messageType === "success"
                ? <CheckCircle size={17} />
                : <AlertCircle size={17} />}
              <span>{message}</span>
            </div>
          )}

          <div className="security-form-actions">
            <button
              type="button"
              className="security-reset-button"
              disabled={isSaving}
              onClick={() => {
                setPasswords({
                  current: "",
                  new: "",
                  confirm: ""
                });
                setMessage("");
              }}
            >
              Clear Fields
            </button>

            <button
              type="submit"
              className="security-save-button"
              disabled={isSaving}
            >
              <ShieldCheck size={17} />
              {isSaving ? "Updating..." : "Update Password"}
            </button>
          </div>

        </form>
      </div>

      <div className="security-tips-card">
        <ShieldCheck size={21} />

        <div>
          <h3>Security Tips</h3>
          <ul>
            <li>Never share your password with anyone.</li>
            <li>Use a unique password for your account.</li>
            <li>Always log out when using a shared device.</li>
          </ul>
        </div>
      </div>

    </div>
  );
};

export default SecuritySection;
