
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  UserRound,
  Mail,
  Phone,
  LockKeyhole,
  Eye,
  EyeOff,
  ArrowRight,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

import Navbar from "../components/layout/Navbar";
import Footer from "../components/layout/Footer";
import "../styles/create-account.css";

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  "http://localhost:5000/api/v1"
).replace(/\/$/, "");

const AUTH_STORAGE_KEY = "jp_auth_session";

export default function CreateAccountPage() {
  const navigate = useNavigate();

  // Form fields
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // UI states
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("");

  // Password requirements
  const hasMinLength = password.length >= 8;
  const hasUppercase = /[A-Z]/.test(password);
  const hasNumber = /[0-9]/.test(password);

  // ==========================================
  // CUSTOMER REGISTRATION
  // ==========================================

  const handleRegister = async (event) => {
    event.preventDefault();

    setMessage("");
    setMessageType("");

    // Validate full name
    if (fullName.trim().length < 2) {
      setMessage("Please enter your full name.");
      setMessageType("error");
      return;
    }

    // Validate phone
    const normalizedPhone = phone.replace(/[\s()-]/g, "");

    if (!/^\+?[1-9]\d{7,14}$/.test(normalizedPhone)) {
      setMessage("Please enter a valid phone number with country code.");
      setMessageType("error");
      return;
    }

    // Validate password
    if (!hasMinLength || !hasUppercase || !hasNumber) {
      setMessage(
        "Password must contain at least 8 characters, one uppercase letter and one number."
      );
      setMessageType("error");
      return;
    }

    // Validate confirm password
    if (password !== confirmPassword) {
      setMessage("Passwords do not match.");
      setMessageType("error");
      return;
    }

    // Validate terms
    if (!acceptedTerms) {
      setMessage("Please accept the Terms & Conditions.");
      setMessageType("error");
      return;
    }

    setIsLoading(true);

    try {
      const response = await fetch(`${API_BASE_URL}/auth/register`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: email.trim().toLowerCase(),
          phone: normalizedPhone,
          password,
          confirmPassword,
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "Account registration failed."
        );
      }

      const { user, session } = result.data || {};

      // Clear previous authentication sessions.
      localStorage.removeItem(AUTH_STORAGE_KEY);
      sessionStorage.removeItem(AUTH_STORAGE_KEY);

      // If Supabase returns a session, authenticate immediately.
      if (session?.access_token && session?.refresh_token && user) {
        const authSession = {
          access_token: session.access_token,
          refresh_token: session.refresh_token,
          expires_at: session.expires_at,
          token_type: session.token_type,
          user,
          profile: {
            id: user.id,
            full_name: fullName.trim(),
            email: user.email,
            phone: normalizedPhone,
            role: "customer",
            is_active: true,
          },
        };

        sessionStorage.setItem(
          AUTH_STORAGE_KEY,
          JSON.stringify(authSession)
        );

        navigate("/customer-account", { replace: true });
        return;
      }

      // Email confirmation is enabled: no session is expected
      // until the customer confirms their email.
      setMessage(
        result.data?.message ||
        "Registration successful. Please verify your email before logging in."
      );

      setMessageType("success");

      // Clear password fields after successful registration.
      setPassword("");
      setConfirmPassword("");

    } catch (error) {
      setMessage(
        error.message === "Failed to fetch"
          ? "Unable to connect to the server. Please check whether the backend is running."
          : error.message || "Something went wrong. Please try again."
      );

      setMessageType("error");
    } finally {
      setIsLoading(false);
    }
  };

  // ==========================================
  // GOOGLE REGISTRATION PLACEHOLDER
  // ==========================================

  const handleGoogleRegister = () => {
    setMessage("Google registration will be connected soon.");
    setMessageType("error");
  };

  return (
    <>
      <Navbar />

      <main className="create-account-page">
        <section className="account-shell">

          {/* SHOWCASE PANEL */}

          <div className="account-showcase">

            <div className="showcase-content">

              <span className="showcase-tag">
                <Sparkles size={15} />
                JP SMART TECH LABS
              </span>

              <h1>
                Bring your
                <span> ideas to life.</span>
              </h1>

              <p>
                Create your account and explore innovative 3D printing,
                custom products and prototyping solutions.
              </p>

              <div className="showcase-benefits">

                <div>
                  <ShieldCheck size={19} />
                  <span>Secure customer account</span>
                </div>

                <div>
                  <Sparkles size={19} />
                  <span>Personalised shopping experience</span>
                </div>

              </div>

            </div>

            <div className="showcase-decoration decoration-one" />
            <div className="showcase-decoration decoration-two" />

            <div className="showcase-footer">
              <span>DESIGN. CREATE. INNOVATE.</span>
              <span>© JP SMART TECH LABS</span>
            </div>

          </div>

          {/* REGISTRATION FORM PANEL */}

          <div className="account-form-panel">

            <div className="account-form-container">

              <div className="account-heading">
                <span className="account-eyebrow">
                  GET STARTED
                </span>

                <h2>Create your account</h2>

                <p>
                  Enter your details to join our community.
                </p>
              </div>

              {/* GOOGLE REGISTRATION */}

              <button
                type="button"
                className="google-register-button"
                onClick={handleGoogleRegister}
                disabled={isLoading}
              >
                <svg viewBox="0 0 48 48" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"
                  />
                  <path
                    fill="#4285F4"
                    d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.24 5.48-4.7 7.18l7.19 5.59c4.2-3.87 6.55-9.58 6.55-17.24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.76-4.59l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.9.94 7.59 2.56 10.78l7.97-6.19Z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 48c6.47 0 11.92-2.13 15.9-5.79l-7.19-5.59c-1.99 1.34-4.53 2.13-8.71 2.13-6.26 0-11.57-4.22-13.46-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z"
                  />
                </svg>

                Continue with Google
              </button>

              <div className="google-register-divider">
                <span>OR REGISTER WITH EMAIL</span>
              </div>

              {/* REGISTRATION FORM */}

              <form
                className="account-form"
                onSubmit={handleRegister}
              >

                {/* FULL NAME */}

                <div className="account-field">

                  <label htmlFor="register-fullname">
                    Full Name
                  </label>

                  <div className="account-input-wrap">
                    <UserRound size={18} />

                    <input
                      id="register-fullname"
                      type="text"
                      placeholder="Enter your full name"
                      value={fullName}
                      onChange={(event) =>
                        setFullName(event.target.value)
                      }
                      autoComplete="name"
                      minLength={2}
                      maxLength={80}
                      required
                      disabled={isLoading}
                    />
                  </div>

                </div>

                {/* EMAIL */}

                <div className="account-field">

                  <label htmlFor="register-email">
                    Email Address
                  </label>

                  <div className="account-input-wrap">
                    <Mail size={18} />

                    <input
                      id="register-email"
                      type="email"
                      placeholder="you@example.com"
                      value={email}
                      onChange={(event) =>
                        setEmail(event.target.value)
                      }
                      autoComplete="email"
                      required
                      disabled={isLoading}
                    />
                  </div>

                </div>

                {/* PHONE */}

                <div className="account-field">

                  <label htmlFor="register-phone">
                    Phone Number
                  </label>

                  <div className="account-input-wrap">
                    <Phone size={18} />

                    <input
                      id="register-phone"
                      type="tel"
                      placeholder="+91 00000 00000"
                      value={phone}
                      onChange={(event) =>
                        setPhone(event.target.value)
                      }
                      autoComplete="tel"
                      required
                      disabled={isLoading}
                    />
                  </div>

                </div>

                {/* PASSWORD */}

                <div className="account-field">

                  <label htmlFor="register-password">
                    Password
                  </label>

                  <div className="account-input-wrap">
                    <LockKeyhole size={18} />

                    <input
                      id="register-password"
                      type={showPassword ? "text" : "password"}
                      placeholder="Create a password"
                      value={password}
                      onChange={(event) =>
                        setPassword(event.target.value)
                      }
                      autoComplete="new-password"
                      minLength={8}
                      maxLength={128}
                      required
                      disabled={isLoading}
                    />

                    <button
                      type="button"
                      className="password-toggle"
                      onClick={() =>
                        setShowPassword(!showPassword)
                      }
                      aria-label="Toggle password visibility"
                      disabled={isLoading}
                    >
                      {showPassword
                        ? <EyeOff size={18} />
                        : <Eye size={18} />}
                    </button>
                  </div>

                  <div className="password-requirements">

                    <p>Password must contain:</p>

                    <span className={hasMinLength ? "requirement-met" : ""}>
                      <span className="requirement-icon">
                        {hasMinLength ? "✓" : "○"}
                      </span>
                      At least 8 characters
                    </span>

                    <span className={hasUppercase ? "requirement-met" : ""}>
                      <span className="requirement-icon">
                        {hasUppercase ? "✓" : "○"}
                      </span>
                      At least one uppercase letter
                    </span>

                    <span className={hasNumber ? "requirement-met" : ""}>
                      <span className="requirement-icon">
                        {hasNumber ? "✓" : "○"}
                      </span>
                      At least one number
                    </span>

                  </div>

                </div>

                {/* CONFIRM PASSWORD */}

                <div className="account-field">

                  <label htmlFor="register-confirm-password">
                    Confirm Password
                  </label>

                  <div className="account-input-wrap">
                    <LockKeyhole size={18} />

                    <input
                      id="register-confirm-password"
                      type={
                        showConfirmPassword ? "text" : "password"
                      }
                      placeholder="Re-enter your password"
                      value={confirmPassword}
                      onChange={(event) =>
                        setConfirmPassword(event.target.value)
                      }
                      autoComplete="new-password"
                      minLength={8}
                      maxLength={128}
                      required
                      disabled={isLoading}
                    />

                    <button
                      type="button"
                      className="password-toggle"
                      onClick={() =>
                        setShowConfirmPassword(!showConfirmPassword)
                      }
                      aria-label="Toggle confirm password visibility"
                      disabled={isLoading}
                    >
                      {showConfirmPassword
                        ? <EyeOff size={18} />
                        : <Eye size={18} />}
                    </button>
                  </div>

                  {confirmPassword &&
                    password !== confirmPassword && (
                      <small className="password-error">
                        Passwords do not match.
                      </small>
                    )}

                </div>

                {/* TERMS AND CONDITIONS */}

                <label className="account-terms">

                  <input
                    type="checkbox"
                    checked={acceptedTerms}
                    onChange={(event) =>
                      setAcceptedTerms(event.target.checked)
                    }
                    disabled={isLoading}
                  />

                  <span>
                    I agree to the{" "}
                    <Link to="/terms-and-conditions">
                      Terms & Conditions
                    </Link>
                    {" "}and privacy policy.
                  </span>

                </label>

                {/* API FEEDBACK */}

                {message && (
                  <p
                    className={`login-message ${
                      messageType === "success"
                        ? "success-message"
                        : "error-message"
                    }`}
                    role="alert"
                  >
                    {message}
                  </p>
                )}

                {/* SUBMIT BUTTON */}

                <button
                  type="submit"
                  className="create-account-button"
                  disabled={
                    !acceptedTerms ||
                    isLoading ||
                    password !== confirmPassword ||
                    !hasMinLength ||
                    !hasUppercase ||
                    !hasNumber
                  }
                >
                  {isLoading ? "Creating Account..." : "Create Account"}

                  {!isLoading && <ArrowRight size={18} />}
                </button>

              </form>

              {/* LOGIN LINK */}

              <div className="account-divider">
                <span>ALREADY HAVE AN ACCOUNT?</span>
              </div>

              <p className="account-login">
                Welcome back!{" "}
                <Link to="/login">Sign in</Link>
              </p>

            </div>

          </div>

        </section>
      </main>

      <Footer />
    </>
  );
}
