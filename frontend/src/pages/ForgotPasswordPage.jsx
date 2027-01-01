import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import "../styles/Login.css";

import { getApiErrorMessage } from "../services/api";
import { requestPasswordReset } from "../services/authService";
import BrandMark from "../components/common/BrandMark";

export default function ForgotPasswordPage() {
  // The page that asked for a login, kept for "Back to Login".
  const returnTo = useLocation().state?.from;
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("error");
  const [isLoading, setIsLoading] = useState(false);
  const [isSent, setIsSent] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (isLoading) return;

    const normalizedEmail = email.trim().toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setMessageType("error");
      setMessage("Please enter a valid email address.");
      return;
    }

    setIsLoading(true);
    setMessage("");

    try {
      const serverMessage = await requestPasswordReset(normalizedEmail);

      setIsSent(true);
      setMessageType("success");
      setMessage(
        serverMessage ||
          "If an account exists for this email, a password reset link has been sent."
      );
    } catch (error) {
      setMessageType("error");
      setMessage(getApiErrorMessage(error));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="login-page">
      <section className="login-card">
        <div className="login-heading">
          <div className="login-logo"><BrandMark size={48} title="JP Smart Tech Labs" /></div>
          <h1>Forgot Password</h1>
          <p>Enter your account email and we will send you a reset link, valid for 10 minutes</p>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="login-field">
            <label htmlFor="forgot-email">Email Address</label>

            <div className="login-input-wrap">
              <span className="input-icon" aria-hidden="true">✉</span>

              <input
                id="forgot-email"
                type="email"
                placeholder="Enter your email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                required
                disabled={isLoading}
              />
            </div>
          </div>

          {message && (
            <p
              className={`login-message ${messageType === "success" ? "success" : ""}`}
              role={messageType === "success" ? "status" : "alert"}
            >
              {message}
            </p>
          )}

          <button
            type="submit"
            className="login-submit"
            disabled={isLoading}
          >
            {isLoading
              ? "Sending..."
              : isSent
                ? "Send Again"
                : "Send Reset Link"}

            {!isLoading && <span aria-hidden="true">→</span>}
          </button>
        </form>

        <p className="register-text">
          Remembered your password? <Link to="/login" state={{ from: returnTo }}>Back to Login</Link>
        </p>

        <p className="login-security">
          <span aria-hidden="true">♢</span>
          Secure authentication by JP Smart Tech Labs
        </p>
      </section>
    </main>
  );
}
