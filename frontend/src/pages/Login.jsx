
import { useEffect, useRef, useState } from "react";
import "../styles/Login.css";

const TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY;

export default function Login() {
  const [role, setRole] = useState("customer");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [captchaToken, setCaptchaToken] = useState("");
  const [message, setMessage] = useState("");

  const captchaRef = useRef(null);
  const widgetId = useRef(null);

  const isSeller = role === "seller";

  // Cloudflare Turnstile
  useEffect(() => {
    if (!TURNSTILE_SITE_KEY || !captchaRef.current) return;

    let script;

    const renderCaptcha = () => {
      if (!window.turnstile || widgetId.current !== null) return;

      widgetId.current = window.turnstile.render(
        captchaRef.current,
        {
          sitekey: TURNSTILE_SITE_KEY,
          callback: (token) => setCaptchaToken(token),
          "expired-callback": () => setCaptchaToken(""),
          "error-callback": () => setCaptchaToken(""),
          theme: "light",
        }
      );
    };

    if (window.turnstile) {
      renderCaptcha();
    } else {
      script = document.getElementById("turnstile-script");

      if (!script) {
        script = document.createElement("script");
        script.id = "turnstile-script";
        script.src =
          "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
        script.async = true;
        script.defer = true;
        document.head.appendChild(script);
      }

      script.addEventListener("load", renderCaptcha);
    }

    return () => {
      script?.removeEventListener("load", renderCaptcha);

      if (widgetId.current !== null && window.turnstile) {
        window.turnstile.remove(widgetId.current);
        widgetId.current = null;
      }
    };
  }, []);

  // Switch between Customer and Seller
  const handleRoleChange = (selectedRole) => {
    setRole(selectedRole);
    setEmail("");
    setPassword("");
    setMessage("");
    setShowPassword(false);
  };

  // Login form
  const handleLogin = (e) => {
    e.preventDefault();
    setMessage("");

    if (!email.trim() || !password) {
      setMessage("Please enter your email and password.");
      return;
    }

    if (TURNSTILE_SITE_KEY && !captchaToken) {
      setMessage("Please complete the security verification.");
      return;
    }

    setMessage(
      `${isSeller ? "Seller" : "Customer"} login interface is ready. Authentication will be connected later.`
    );
  };

  // Google login
  const handleGoogleLogin = () => {
    setMessage(
      `Google ${isSeller ? "Seller" : "Customer"} login will be connected later.`
    );
  };

  return (
    <main className="login-page">
      <section className="login-card">

        {/* Heading */}

        <div className="login-heading">
          <div className="login-logo">JP</div>

          <h1>Welcome Back</h1>

          <p>
            Login to your JP Smart Tech Labs account
          </p>
        </div>

        {/* Customer / Seller Tabs */}

        <div
          className="login-role-switch"
          role="group"
          aria-label="Select account type"
        >
          <button
            type="button"
            className={`role-tab ${
              role === "customer" ? "active" : ""
            }`}
            onClick={() => handleRoleChange("customer")}
            aria-pressed={role === "customer"}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
              <circle cx="12" cy="7" r="4" />
            </svg>

            Customer
          </button>

          <button
            type="button"
            className={`role-tab ${
              role === "seller" ? "active" : ""
            }`}
            onClick={() => handleRoleChange("seller")}
            aria-pressed={role === "seller"}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M3 10h18" />
              <path d="M5 10V20h14V10" />
              <path d="M3 10l2-6h14l2 6" />
              <path d="M9 20v-6h6v6" />
            </svg>

            Seller
          </button>
        </div>

        {/* Shared Login Form */}

        <form onSubmit={handleLogin}>

          {/* Email */}

          <div className="login-field">
            <label htmlFor="login-email">
              {isSeller ? "Seller Email" : "Email Address"}
            </label>

            <div className="login-input-wrap">
              <span className="input-icon">✉</span>

              <input
                id="login-email"
                type="email"
                placeholder={
                  isSeller
                    ? "Enter seller email"
                    : "Enter your email"
                }
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                required
              />
            </div>
          </div>

          {/* Password */}

          <div className="login-field">
            <label htmlFor="login-password">
              Password
            </label>

            <div className="login-input-wrap">
              <span className="input-icon">♙</span>

              <input
                id="login-password"
                type={showPassword ? "text" : "password"}
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
              />

              <button
                type="button"
                className="password-toggle"
                onClick={() =>
                  setShowPassword(!showPassword)
                }
                aria-label={
                  showPassword ? "Hide password" : "Show password"
                }
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
          </div>

          {/* Remember / Forgot Password */}

          <div className="login-options">
            <label className="remember-option">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) =>
                  setRememberMe(e.target.checked)
                }
              />

              <span>Remember me</span>
            </label>

            <a href="/forgot-password">
              Forgot password?
            </a>
          </div>

          {/* Cloudflare Turnstile */}

          <div className="turnstile-container">
            {TURNSTILE_SITE_KEY ? (
              <div ref={captchaRef}></div>
            ) : (
              <div className="turnstile-placeholder">
                <span className="captcha-symbol">◈</span>

                <div>
                  <strong>Bot Protection</strong>
                  <small>
                    Cloudflare Turnstile will appear here
                  </small>
                </div>

                <span className="security-icon">✓</span>
              </div>
            )}
          </div>

          {/* Feedback */}

          {message && (
            <p className="login-message" role="status">
              {message}
            </p>
          )}

          {/* Dynamic Login Button */}

          <button
            type="submit"
            className="login-submit"
          >
            {isSeller ? "Seller Login" : "Customer Login"}
            <span>→</span>
          </button>
        </form>

        {/* Google Login */}

        <div className="login-divider">
          <span></span>
          <p>OR</p>
          <span></span>
        </div>

        <button
          type="button"
          className="google-login"
          onClick={handleGoogleLogin}
        >
          <span className="google-icon">G</span>
          Continue with Google
        </button>

        {/* Registration */}

        <p className="register-text">
          {isSeller
            ? "Want to sell with us?"
            : "Don't have an account?"}

          <a href="/register">
            {isSeller ? " Become a Seller" : " Create Account"}
          </a>
        </p>

        {/* Footer */}

        <p className="login-security">
          <span>♢</span>
          Secure authentication by JP Smart Tech Labs
        </p>

      </section>
    </main>
  );
}
