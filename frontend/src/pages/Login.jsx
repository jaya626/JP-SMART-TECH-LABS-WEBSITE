import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useLocation } from "react-router-dom";
import "../styles/Login.css";

import {
  clearAuthSession,
  getApiErrorMessage,
  getAuthSession,
  getHomePathForRole,
  isSessionExpired,
  isUsableSession,
  saveAuthSession,
} from "../services/api";
import {
  beginGoogleSignIn,
  loginUser,
  resendVerificationEmail,
} from "../services/authService";

const TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY;

// Only same-site paths are allowed as a post-login destination.
const getSafeRedirectPath = (from) =>
  typeof from?.pathname === "string" &&
  from.pathname.startsWith("/") &&
  !from.pathname.startsWith("//") &&
  from.pathname !== "/login"
    ? `${from.pathname}${from.search || ""}${from.hash || ""}`
    : null;

// Where to go after logging in: back to the page that sent the visitor here
// (cart, checkout, wishlist...), or the account home when they used the
// navbar's Log in button. Sellers only return to seller pages and customers
// never to them.
const getPostLoginPath = (from, role) => {
  const requestedPath = getSafeRedirectPath(from);
  const isSellerPath = requestedPath?.startsWith("/seller");

  return requestedPath && isSellerPath === (role === "seller")
    ? requestedPath
    : getHomePathForRole(role);
};

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();

  const [role, setRole] = useState(
    location.state?.from?.pathname?.startsWith("/seller") ? "seller" : "customer"
  );
  const [email, setEmail] = useState(location.state?.email || "");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [captchaToken, setCaptchaToken] = useState("");
  // Success notices (e.g. after a password reset) arrive through router state.
  const [message, setMessage] = useState(location.state?.notice || "");
  const [messageType, setMessageType] = useState(
    location.state?.notice ? "success" : "error"
  );
  const [isLoading, setIsLoading] = useState(false);
  // Set when the account exists but its email is not verified yet.
  const [needsVerification, setNeedsVerification] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);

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
  // TURNSTILE TOKENS ARE SINGLE USE
  // ==========================================

  const resetCaptcha = () => {
    setCaptchaToken("");

    if (widgetId.current !== null && window.turnstile) {
      window.turnstile.reset(widgetId.current);
    }
  };

  const showError = (text) => {
    setMessageType("error");
    setMessage(text);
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
    resetCaptcha();
  };

  // ==========================================
  // LOGIN API
  // ==========================================

  const handleLogin = async (e) => {
    e.preventDefault();

    if (isLoading) return;

    setMessage("");
    setNeedsVerification(false);

    if (!email.trim() || !password) {
      showError("Please enter your email and password.");
      return;
    }

    if (TURNSTILE_SITE_KEY && !captchaToken) {
      showError("Please complete the security verification.");
      return;
    }

    setIsLoading(true);

    try {
      const { user, profile, session } = await loginUser({
        email: email.trim(),
        password,
        accountType: role,
        captchaToken,
      });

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

      if (!["customer", "seller"].includes(profile.role)) {
        throw new Error("This account type is not supported.");
      }

      saveAuthSession({ session, user, profile }, { remember: rememberMe });

      setPassword("");

      navigate(getPostLoginPath(location.state?.from, profile.role), { replace: true });
    } catch (error) {
      clearAuthSession();
      resetCaptcha();
      setNeedsVerification(error?.data?.details?.code === "EMAIL_NOT_VERIFIED");
      showError(getApiErrorMessage(error));
    } finally {
      setIsLoading(false);
    }
  };

  // The password was just accepted by the server, which proves the
  // pending account is theirs, so a new link can be sent right away.
  const handleResendVerification = async () => {
    if (isResending) return;

    setIsResending(true);

    try {
      const text = await resendVerificationEmail({
        email: email.trim().toLowerCase(),
        password,
      });

      setNeedsVerification(false);
      setMessageType("success");
      setMessage(text);
    } catch (error) {
      showError(getApiErrorMessage(error));
    } finally {
      setIsResending(false);
    }
  };

  // ==========================================
  // GOOGLE LOGIN
  // Leaves the site for Google; /auth/callback finishes the sign-in.
  // ==========================================

  const handleGoogleLogin = async () => {
    if (isGoogleLoading || isLoading) return;

    setMessage("");
    setNeedsVerification(false);
    setIsGoogleLoading(true);

    try {
      await beginGoogleSignIn({
        accountType: role,
        from: getSafeRedirectPath(location.state?.from),
        remember: rememberMe,
      });
    } catch (error) {
      showError(getApiErrorMessage(error));
      setIsGoogleLoading(false);
    }
  };

  // ==========================================
  // ALREADY SIGNED IN
  // ==========================================

  const existingSession = getAuthSession();

  if (
    !isLoading &&
    isUsableSession(existingSession) &&
    !isSessionExpired(existingSession)
  ) {
    return (
      // Same destination as after a fresh login: this also runs on the
      // re-render right after logging in, so it must not send everyone
      // to the account page.
      <Navigate
        to={getPostLoginPath(location.state?.from, existingSession.profile.role)}
        replace
      />
    );
  }

  // ==========================================
  // UI
  // ==========================================

  return (
    <main className="login-page">
      <section className="login-card">

        {/* Heading */}

        <div className="login-heading">
          <div className="login-logo"><img src="/brand/jp-mark.webp" alt="JP Smart Tech Labs" width="32" height="23" /></div>
          <h1>Welcome back</h1>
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
              <span className="input-icon" aria-hidden="true">✉</span>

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
              <span className="input-icon" aria-hidden="true">♙</span>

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
                onClick={() => setShowPassword((visible) => !visible)}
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

            <Link to="/forgot-password">Forgot password?</Link>
          </div>

          {/* Turnstile */}

          <div className="turnstile-container">
            {TURNSTILE_SITE_KEY ? (
              <div ref={captchaRef}></div>
            ) : (
              <div className="turnstile-placeholder">
                <span className="captcha-symbol" aria-hidden="true">◈</span>
                <div>
                  <strong>Bot Protection</strong>
                  <small>
                    Cloudflare Turnstile will appear here
                  </small>
                </div>
                <span className="security-icon" aria-hidden="true">✓</span>
              </div>
            )}
          </div>

          {/* Feedback */}

          {message && (
            <p
              className={`login-message ${messageType === "success" ? "success" : ""}`}
              role={messageType === "success" ? "status" : "alert"}
            >
              {message}
              {needsVerification && (
                <>
                  {" "}
                  <button
                    type="button"
                    className="login-inline-action"
                    onClick={handleResendVerification}
                    disabled={isResending}
                  >
                    {isResending ? "Sending..." : "Resend verification email"}
                  </button>
                </>
              )}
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

            {!isLoading && <span aria-hidden="true">→</span>}
          </button>
        </form>

        {/* Google Login */}

        <div className="login-divider">
          <span></span>
          <p>or</p>
          <span></span>
        </div>

        <button
          type="button"
          className="google-login"
          onClick={handleGoogleLogin}
          disabled={isLoading || isGoogleLoading}
        >
          <span className="google-icon">G</span>
          {isGoogleLoading ? "Opening Google..." : "Continue with Google"}
        </button>

        {/* Registration */}

        <p className="register-text">
          {isSeller
            ? "Want to sell with us? "
            : "Don't have an account? "}

          <Link to={isSeller ? "/contact" : "/register"}>
            {isSeller ? "Contact Us" : "Create Account"}
          </Link>
        </p>

        {/* Footer */}

        <p className="login-security">
          <span aria-hidden="true">♢</span>
          Secure authentication by JP Smart Tech Labs
        </p>

      </section>
    </main>
  );
}

