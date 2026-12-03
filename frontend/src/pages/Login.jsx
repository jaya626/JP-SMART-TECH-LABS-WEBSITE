
import { useEffect, useRef, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import "../styles/Login.css";

const TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY;

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  "http://localhost:5000/api/v1"
).replace(/\/$/, "");

const AUTH_STORAGE_KEY = "jp_auth_session";

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();

  const [role, setRole] = useState("customer");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [captchaToken, setCaptchaToken] = useState("");
  const [message, setMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const captchaRef = useRef(null);
  const widgetId = useRef(null);

  const isSeller = role === "seller";

  // ==========================================
  // CLOUDFLARE TURNSTILE
  // ==========================================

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

  // ==========================================
  // SAVE SESSION
  // ==========================================

  const saveSession = (sessionData, user, profile) => {
    const authSession = {
      access_token: sessionData.access_token,
      refresh_token: sessionData.refresh_token,
      expires_at: sessionData.expires_at,
      token_type: sessionData.token_type,
      user,
      profile,
    };

    localStorage.removeItem(AUTH_STORAGE_KEY);
    sessionStorage.removeItem(AUTH_STORAGE_KEY);

    const storage = rememberMe ? localStorage : sessionStorage;

    storage.setItem(
      AUTH_STORAGE_KEY,
      JSON.stringify(authSession)
    );
  };

  // ==========================================
  // SWITCH CUSTOMER / SELLER
  // ==========================================

  const handleRoleChange = (selectedRole) => {
    if (isLoading) return;

    setRole(selectedRole);
    setEmail("");
    setPassword("");
    setMessage("");
    setShowPassword(false);
    setCaptchaToken("");

    if (widgetId.current !== null && window.turnstile) {
      window.turnstile.reset(widgetId.current);
    }
  };

  // ==========================================
  // LOGIN API
  // ==========================================

  const handleLogin = async (e) => {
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

    setIsLoading(true);

    try {
      const response = await fetch(`${API_BASE_URL}/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: email.trim(),
          password,
          accountType: role,
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "Login failed. Please try again."
        );
      }

      const { user, profile, session } = result.data || {};

      if (
        !user ||
        !profile ||
        !session?.access_token ||
        !session?.refresh_token
      ) {
        throw new Error("Invalid authentication response from server.");
      }

      // Check the trusted role returned by the backend.
      if (profile.role !== role) {
        throw new Error(
          "Your account does not have permission to access this login portal."
        );
      }

      if (profile.is_active !== true) {
        throw new Error("Your account is inactive.");
      }

      saveSession(session, user, profile);

      setPassword("");

      // Redirect based on the trusted profile role.
      if (profile.role === "customer") {
        const from = location.state?.from;

        const requestedPath =
          typeof from?.pathname === "string" &&
          from.pathname.startsWith("/") &&
          !from.pathname.startsWith("//") &&
          from.pathname !== "/login"
            ? `${from.pathname}${from.search || ""}${from.hash || ""}`
            : "/customer-account";

        navigate(requestedPath, { replace: true });
      } else if (profile.role === "seller") {
        navigate("/seller/dashboard", { replace: true });
      } else {
        localStorage.removeItem(AUTH_STORAGE_KEY);
        sessionStorage.removeItem(AUTH_STORAGE_KEY);
        throw new Error("This account type is not supported.");
      }
    } catch (error) {
      setMessage(
        error.message === "Failed to fetch"
          ? "Unable to connect to the server. Please check whether the backend is running."
          : error.message || "Something went wrong. Please try again."
      );
    } finally {
      setIsLoading(false);
    }
  };

  // ==========================================
  // GOOGLE LOGIN PLACEHOLDER
  // ==========================================

  const handleGoogleLogin = () => {
    setMessage(
      `Google ${isSeller ? "Seller" : "Customer"} login is not connected yet.`
    );
  };

  // ==========================================
  // UI
  // ==========================================

  return (
    <main className="login-page">
      <section className="login-card">

        {/* Heading */}

        <div className="login-heading">
          <div className="login-logo">JP</div>
          <h1>Welcome Back</h1>
          <p>Login to your JP Smart Tech Labs account</p>
        </div>

        {/* Customer / Seller Tabs */}

        <div
          className="login-role-switch"
          role="group"
          aria-label="Select account type"
        >
          <button
            type="button"
            className={`role-tab ${role === "customer" ? "active" : ""}`}
            onClick={() => handleRoleChange("customer")}
            aria-pressed={role === "customer"}
            disabled={isLoading}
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
            className={`role-tab ${role === "seller" ? "active" : ""}`}
            onClick={() => handleRoleChange("seller")}
            aria-pressed={role === "seller"}
            disabled={isLoading}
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

        {/* Login Form */}

        <form onSubmit={handleLogin}>

          {/* Email */}

          <div className="login-field">
            <label htmlFor="login-email">
              {isSeller ? "Seller Email" : "Email Address"}
            </label>

            <div className="login-input-wrap">
              <span className="input-icon">âœ‰</span>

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
                disabled={isLoading}
              />
            </div>
          </div>

          {/* Password */}

          <div className="login-field">
            <label htmlFor="login-password">Password</label>

            <div className="login-input-wrap">
              <span className="input-icon">â™™</span>

              <input
                id="login-password"
                type={showPassword ? "text" : "password"}
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
                disabled={isLoading}
              />

              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={
                  showPassword ? "Hide password" : "Show password"
                }
                disabled={isLoading}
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
                onChange={(e) => setRememberMe(e.target.checked)}
                disabled={isLoading}
              />
              <span>Remember me</span>
            </label>

            <a href="/forgot-password">Forgot password?</a>
          </div>

          {/* Turnstile */}

          <div className="turnstile-container">
            {TURNSTILE_SITE_KEY ? (
              <div ref={captchaRef}></div>
            ) : (
              <div className="turnstile-placeholder">
                <span className="captcha-symbol">â—ˆ</span>
                <div>
                  <strong>Bot Protection</strong>
                  <small>
                    Cloudflare Turnstile will appear here
                  </small>
                </div>
                <span className="security-icon">âœ“</span>
              </div>
            )}
          </div>

          {/* Feedback */}

          {message && (
            <p className="login-message" role="alert">
              {message}
            </p>
          )}

          {/* Login Button */}

          <button
            type="submit"
            className="login-submit"
            disabled={isLoading}
          >
            {isLoading
              ? "Signing in..."
              : isSeller
                ? "Seller Login"
                : "Customer Login"}

            {!isLoading && <span>â†’</span>}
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
          disabled={isLoading}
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
          <span>â™¢</span>
          Secure authentication by JP Smart Tech Labs
        </p>

      </section>
    </main>
  );
}

