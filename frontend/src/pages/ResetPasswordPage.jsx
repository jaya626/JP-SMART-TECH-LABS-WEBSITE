import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { LockKeyhole } from "lucide-react";
import "../styles/Login.css";

import { clearAuthSession, getApiErrorMessage } from "../services/api";
import { resetPassword } from "../services/authService";
import BrandMark from "../components/common/BrandMark";

// Our emailed link: /reset-password?token=... (sent through Resend).
// Supabase's own link returns with the session in the URL fragment:
// #access_token=...&type=recovery, or #error=...&error_description=...
const readRecoveryFragment = () => {
  const tokenHash = new URLSearchParams(window.location.search).get("token");

  if (tokenHash) {
    return { token: "", tokenHash, linkError: "" };
  }

  const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));

  if (params.get("error") || params.get("error_code")) {
    return {
      token: "",
      linkError:
        params.get("error_code") === "otp_expired"
          ? "This password reset link has expired. Please request a new one."
          : params.get("error_description") ||
            "This password reset link is invalid. Please request a new one.",
    };
  }

  const token = params.get("access_token");

  if (token && params.get("type") === "recovery") {
    return { token, linkError: "" };
  }

  return {
    token: "",
    linkError: "Open this page from the password reset link sent to your email.",
  };
};

export default function ResetPasswordPage() {
  const navigate = useNavigate();

  // Read once on first render (before the fragment is removed below).
  const [{ token, tokenHash, linkError }, setLink] = useState(readRecoveryFragment);

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const hasMinLength = password.length >= 8;
  const hasUppercase = /[A-Z]/.test(password);
  const hasNumber = /[0-9]/.test(password);

  // Remove the tokens from the address bar and browser history.
  useEffect(() => {
    if (window.location.hash || window.location.search) {
      window.history.replaceState(window.history.state, "", window.location.pathname);
    }
  }, []);

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (isLoading) return;

    setMessage("");

    if (!hasMinLength || !hasUppercase || !hasNumber) {
      setMessage(
        "Password must contain at least 8 characters, one uppercase letter and one number."
      );
      return;
    }

    if (password !== confirmPassword) {
      setMessage("Passwords do not match.");
      return;
    }

    setIsLoading(true);

    try {
      const notice = await resetPassword({
        recoveryToken: token,
        tokenHash,
        password,
        confirmPassword,
      });

      // The server signs out every session after a password change.
      clearAuthSession();

      navigate("/login", {
        replace: true,
        state: {
          notice:
            notice || "Password updated successfully. Please log in with your new password.",
        },
      });
    } catch (error) {
      // Expired or used link: only a new one helps.
      if (error?.status === 401) {
        setLink({ token: "", tokenHash: "", linkError: getApiErrorMessage(error) });
        return;
      }

      setMessage(getApiErrorMessage(error));
      setIsLoading(false);
    }
  };

  return (
    <main className="login-page">
      <section className="login-card">
        <div className="login-heading">
          <div className="login-logo"><BrandMark size={48} title="JP Smart Tech Labs" /></div>
          <h1>Set New Password</h1>
          <p>Choose a new password for your JP Smart Tech Labs account</p>
        </div>

        {!token && !tokenHash ? (
          <>
            <p className="login-message" role="alert">
              {linkError}
            </p>

            <Link to="/forgot-password" className="login-submit">
              Request New Link
              <span aria-hidden="true">→</span>
            </Link>
          </>
        ) : (
          <form onSubmit={handleSubmit} noValidate>
            <div className="login-field">
              <label htmlFor="reset-password">New Password</label>

              <div className="login-input-wrap">
                <LockKeyhole className="input-icon" size={18} strokeWidth={1.8} aria-hidden="true" />

                <input
                  id="reset-password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter a new password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="new-password"
                  aria-describedby="reset-password-rules"
                  required
                  disabled={isLoading}
                />

                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword((visible) => !visible)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  disabled={isLoading}
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>

              <ul id="reset-password-rules" className="password-rules">
                <li className={hasMinLength ? "met" : ""}>At least 8 characters</li>
                <li className={hasUppercase ? "met" : ""}>One uppercase letter</li>
                <li className={hasNumber ? "met" : ""}>One number</li>
                <li>Different from your current password</li>
              </ul>
            </div>

            <div className="login-field">
              <label htmlFor="reset-confirm-password">Confirm Password</label>

              <div className="login-input-wrap">
                <LockKeyhole className="input-icon" size={18} strokeWidth={1.8} aria-hidden="true" />

                <input
                  id="reset-confirm-password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Re-enter the new password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  autoComplete="new-password"
                  required
                  disabled={isLoading}
                />
              </div>
            </div>

            {message && (
              <p className="login-message" role="alert">
                {message}
              </p>
            )}

            <button
              type="submit"
              className="login-submit"
              disabled={isLoading}
            >
              {isLoading ? "Updating..." : "Update Password"}
              {!isLoading && <span aria-hidden="true">→</span>}
            </button>
          </form>
        )}

        <p className="register-text">
          <Link to="/login">Back to Login</Link>
        </p>

        <p className="login-security">
          <span aria-hidden="true">♢</span>
          Secure authentication by JP Smart Tech Labs
        </p>
      </section>
    </main>
  );
}
