import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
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
  MailCheck,
  RotateCw,
} from "lucide-react";

import Navbar from "../components/layout/Navbar";
import Footer from "../components/layout/Footer";
import "../styles/create-account.css";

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
  registerCustomer,
  resendVerificationEmail,
} from "../services/authService";

// ==========================================
// VALIDATION (mirrors the server rules)
// ==========================================

const RESEND_COOLDOWN_SECONDS = 60;
const NAME_PATTERN = /^\p{L}[\p{L}\p{M} .'-]*$/u;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^\+?[1-9]\d{7,14}$/;

const cleanName = (value) => value.trim().replace(/\s+/g, " ");

// Strips spaces, dashes and brackets; a 10-digit Indian mobile
// number gets the +91 country code.
const normalizePhone = (value) => {
  const compact = value.replace(/[\s()-]/g, "");
  return /^[6-9]\d{9}$/.test(compact) ? `+91${compact}` : compact;
};

const passwordChecks = (password) => ({
  length: password.length >= 8 && password.length <= 128,
  uppercase: /[A-Z]/.test(password),
  number: /[0-9]/.test(password),
});

const validateForm = (form) => {
  const errors = {};
  const name = cleanName(form.fullName);
  const email = form.email.trim();
  const checks = passwordChecks(form.password);

  if (name.length < 2 || name.length > 80) {
    errors.fullName = "Please enter your full name (2 to 80 characters).";
  } else if (!NAME_PATTERN.test(name)) {
    errors.fullName =
      "Names can only contain letters, spaces, dots, apostrophes and hyphens.";
  }

  if (!email) {
    errors.email = "Please enter your email address.";
  } else if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
    errors.email = "Please enter a valid email address.";
  }

  if (!form.phone.trim()) {
    errors.phone = "Please enter your phone number.";
  } else if (!PHONE_PATTERN.test(normalizePhone(form.phone))) {
    errors.phone = "Enter a 10-digit mobile number, or include the country code.";
  }

  if (!form.password) {
    errors.password = "Please create a password.";
  } else if (!checks.length || !checks.uppercase || !checks.number) {
    errors.password = "Your password doesn't meet the requirements below.";
  }

  if (!form.confirmPassword) {
    errors.confirmPassword = "Please re-enter your password.";
  } else if (form.confirmPassword !== form.password) {
    errors.confirmPassword = "Passwords do not match.";
  }

  if (!form.acceptedTerms) {
    errors.acceptedTerms = "Please accept the Terms & Conditions to continue.";
  }

  return errors;
};

const EMPTY_FORM = {
  fullName: "",
  email: "",
  phone: "",
  password: "",
  confirmPassword: "",
  acceptedTerms: false,
};

export default function CreateAccountPage() {
  const navigate = useNavigate();

  const [form, setForm] = useState(EMPTY_FORM);
  const [touched, setTouched] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState({});

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("");
  const [emailAction, setEmailAction] = useState(null);

  // After registering: the "check your inbox" screen.
  const [sentTo, setSentTo] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [isResending, setIsResending] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  // Kept in memory only, so "Resend" can prove the account is theirs.
  const passwordForResend = useRef("");

  useEffect(() => {
    if (cooldown <= 0) return undefined;

    const timer = setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  // Forget the password if the page is left.
  useEffect(() => () => {
    passwordForResend.current = "";
  }, []);

  const clientErrors = validateForm(form);
  const checks = passwordChecks(form.password);

  // A field shows its error once it was left or the form was submitted.
  const errorFor = (field) =>
    serverErrors[field] ||
    ((touched[field] || submitted) ? clientErrors[field] : "");

  const updateField = (field) => (event) => {
    const value =
      event.target.type === "checkbox"
        ? event.target.checked
        : event.target.value;

    setForm((current) => ({ ...current, [field]: value }));
    setServerErrors((current) => ({ ...current, [field]: "" }));
  };

  const markTouched = (field) => () =>
    setTouched((current) => ({ ...current, [field]: true }));

  const fieldProps = (field) => {
    const error = errorFor(field);

    return {
      value: form[field],
      onChange: updateField(field),
      onBlur: markTouched(field),
      disabled: isLoading,
      "aria-invalid": error ? "true" : "false",
      "aria-describedby": error ? `${field}-error` : undefined,
    };
  };

  const renderError = (field) => {
    const error = errorFor(field);

    return error ? (
      <small id={`${field}-error`} className="field-error" role="alert">
        {error}
      </small>
    ) : null;
  };

  const showMessage = (text, type = "error") => {
    setMessage(text);
    setMessageType(type);
  };

  // ==========================================
  // CUSTOMER REGISTRATION
  // ==========================================

  const handleRegister = async (event) => {
    event.preventDefault();

    if (isLoading) return;

    setSubmitted(true);
    setServerErrors({});
    setMessage("");
    setEmailAction(null);

    if (Object.keys(clientErrors).length > 0) {
      const firstField = Object.keys(clientErrors)[0];
      document
        .getElementById(`register-${firstField}`)
        ?.focus();
      return;
    }

    const payload = {
      fullName: cleanName(form.fullName),
      email: form.email.trim().toLowerCase(),
      phone: normalizePhone(form.phone),
      password: form.password,
      confirmPassword: form.confirmPassword,
    };

    setIsLoading(true);

    try {
      const result = await registerCustomer(payload);
      const { user, session } = result || {};

      clearAuthSession();

      // Email confirmation disabled in Supabase: signed in straight away.
      if (session?.access_token && session?.refresh_token && user) {
        saveAuthSession(
          {
            session,
            user,
            profile: {
              id: user.id,
              full_name: payload.fullName,
              email: user.email,
              phone: payload.phone,
              role: "customer",
              is_active: true,
            },
          },
          { remember: false }
        );

        navigate("/customer-account", { replace: true });
        return;
      }

      passwordForResend.current = payload.password;
      setSentTo(payload.email);
      setCooldown(RESEND_COOLDOWN_SECONDS);
      setForm(EMPTY_FORM);
      setTouched({});
      setSubmitted(false);
      showMessage(result?.message || "We've sent a verification link to your email.", "success");
    } catch (error) {
      const fieldErrors = {};

      (error?.data?.errors || []).forEach(({ field, message: text }) => {
        if (field && !fieldErrors[field]) fieldErrors[field] = text;
      });

      setServerErrors(fieldErrors);

      const code = error?.data?.details?.code;

      if (code === "EMAIL_EXISTS" || code === "EMAIL_NOT_VERIFIED") {
        setEmailAction(code);
      }

      showMessage(
        Object.keys(fieldErrors).length
          ? "Please correct the highlighted fields."
          : getApiErrorMessage(error)
      );
    } finally {
      setIsLoading(false);
    }
  };

  // ==========================================
  // RESEND / START OVER
  // ==========================================

  const handleResend = async () => {
    if (isResending || cooldown > 0) return;

    setIsResending(true);

    try {
      const text = await resendVerificationEmail({
        email: sentTo,
        password: passwordForResend.current,
      });

      showMessage(text || "A new verification link has been sent.", "success");
      setCooldown(RESEND_COOLDOWN_SECONDS);
    } catch (error) {
      showMessage(getApiErrorMessage(error));
    } finally {
      setIsResending(false);
    }
  };

  // Google creates the account on first sign-in (no email link needed:
  // Google has already verified the address).
  const handleGoogleRegister = async () => {
    if (isGoogleLoading || isLoading) return;

    setMessage("");
    setIsGoogleLoading(true);

    try {
      await beginGoogleSignIn({ accountType: "customer" });
    } catch (error) {
      showMessage(getApiErrorMessage(error));
      setIsGoogleLoading(false);
    }
  };

  const startOver = () => {
    passwordForResend.current = "";
    setSentTo("");
    setMessage("");
    setCooldown(0);
  };

  // Already signed in: no need to register again.
  const existingSession = getAuthSession();

  if (
    !isLoading &&
    !sentTo &&
    isUsableSession(existingSession) &&
    !isSessionExpired(existingSession)
  ) {
    return (
      <Navigate
        to={getHomePathForRole(existingSession.profile.role)}
        replace
      />
    );
  }

  const feedback = message && (
    <p
      className={`account-message ${messageType === "success" ? "is-success" : "is-error"}`}
      role={messageType === "success" ? "status" : "alert"}
    >
      {message}
      {emailAction === "EMAIL_EXISTS" && (
        <>
          {" "}
          <Link to="/login">Log in</Link> or{" "}
          <Link to="/forgot-password">reset your password</Link>.
        </>
      )}
      {emailAction === "EMAIL_NOT_VERIFIED" && (
        <>
          {" "}
          <Link to="/forgot-password">Forgot password?</Link>
        </>
      )}
    </p>
  );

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
                  <span>Secure, email-verified account</span>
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

          {/* FORM PANEL */}

          <div className="account-form-panel">

            <div className="account-form-container">

              {sentTo ? (

                /* CHECK YOUR INBOX */

                <div className="verify-sent">
                  <span className="verify-sent-icon">
                    <MailCheck size={30} />
                  </span>

                  <span className="account-eyebrow">ALMOST THERE</span>

                  <h2>Check your inbox</h2>

                  <p>
                    We sent a verification link to{" "}
                    <strong>{sentTo}</strong>. Open it to activate your
                    account and sign in.
                  </p>

                  <ul className="verify-sent-tips">
                    <li>The link works once and expires after a short time.</li>
                    <li>Can't find it? Check your spam or promotions folder.</li>
                  </ul>

                  {feedback}

                  <button
                    type="button"
                    className="create-account-button"
                    onClick={handleResend}
                    disabled={isResending || cooldown > 0}
                  >
                    <RotateCw size={17} />
                    {isResending
                      ? "Sending..."
                      : cooldown > 0
                        ? `Resend link in ${cooldown}s`
                        : "Resend verification link"}
                  </button>

                  <p className="account-login">
                    Wrong email?{" "}
                    <button type="button" className="link-button" onClick={startOver}>
                      Start over
                    </button>
                    {" · "}
                    <Link to="/login">Go to login</Link>
                  </p>
                </div>

              ) : (
                <>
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
                    disabled={isLoading || isGoogleLoading}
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

                    {isGoogleLoading ? "Opening Google..." : "Continue with Google"}
                  </button>

                  <div className="google-register-divider">
                    <span>OR REGISTER WITH EMAIL</span>
                  </div>

                  {/* REGISTRATION FORM */}

                  <form
                    className="account-form"
                    onSubmit={handleRegister}
                    noValidate
                  >

                    {/* FULL NAME */}

                    <div className="account-field">
                      <label htmlFor="register-fullName">Full Name</label>

                      <div className={`account-input-wrap ${errorFor("fullName") ? "has-error" : ""}`}>
                        <UserRound size={18} />
                        <input
                          id="register-fullName"
                          type="text"
                          placeholder="Enter your full name"
                          autoComplete="name"
                          maxLength={80}
                          {...fieldProps("fullName")}
                        />
                      </div>

                      {renderError("fullName")}
                    </div>

                    {/* EMAIL */}

                    <div className="account-field">
                      <label htmlFor="register-email">Email Address</label>

                      <div className={`account-input-wrap ${errorFor("email") ? "has-error" : ""}`}>
                        <Mail size={18} />
                        <input
                          id="register-email"
                          type="email"
                          placeholder="you@example.com"
                          autoComplete="email"
                          inputMode="email"
                          maxLength={254}
                          {...fieldProps("email")}
                        />
                      </div>

                      {renderError("email")}
                    </div>

                    {/* PHONE */}

                    <div className="account-field">
                      <label htmlFor="register-phone">Phone Number</label>

                      <div className={`account-input-wrap ${errorFor("phone") ? "has-error" : ""}`}>
                        <Phone size={18} />
                        <input
                          id="register-phone"
                          type="tel"
                          placeholder="98765 43210"
                          autoComplete="tel"
                          inputMode="tel"
                          maxLength={20}
                          {...fieldProps("phone")}
                        />
                      </div>

                      {errorFor("phone") ? (
                        renderError("phone")
                      ) : (
                        <small className="field-hint">
                          Indian numbers get +91 automatically.
                        </small>
                      )}
                    </div>

                    {/* PASSWORD */}

                    <div className="account-field">
                      <label htmlFor="register-password">Password</label>

                      <div className={`account-input-wrap ${errorFor("password") ? "has-error" : ""}`}>
                        <LockKeyhole size={18} />
                        <input
                          id="register-password"
                          type={showPassword ? "text" : "password"}
                          placeholder="Create a password"
                          autoComplete="new-password"
                          maxLength={128}
                          {...fieldProps("password")}
                        />

                        <button
                          type="button"
                          className="password-toggle"
                          onClick={() => setShowPassword(!showPassword)}
                          aria-label={showPassword ? "Hide password" : "Show password"}
                          disabled={isLoading}
                        >
                          {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                        </button>
                      </div>

                      {renderError("password")}

                      <div className="password-requirements" aria-live="polite">
                        <p>Password must contain:</p>

                        {[
                          ["length", "8 to 128 characters"],
                          ["uppercase", "At least one uppercase letter"],
                          ["number", "At least one number"],
                        ].map(([key, label]) => (
                          <span key={key} className={checks[key] ? "requirement-met" : ""}>
                            <span className="requirement-icon" aria-hidden="true">
                              {checks[key] ? "✓" : "○"}
                            </span>
                            {label}
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* CONFIRM PASSWORD */}

                    <div className="account-field">
                      <label htmlFor="register-confirmPassword">Confirm Password</label>

                      <div className={`account-input-wrap ${errorFor("confirmPassword") ? "has-error" : ""}`}>
                        <LockKeyhole size={18} />
                        <input
                          id="register-confirmPassword"
                          type={showConfirmPassword ? "text" : "password"}
                          placeholder="Re-enter your password"
                          autoComplete="new-password"
                          maxLength={128}
                          {...fieldProps("confirmPassword")}
                        />

                        <button
                          type="button"
                          className="password-toggle"
                          onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                          aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                          disabled={isLoading}
                        >
                          {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                        </button>
                      </div>

                      {form.confirmPassword &&
                      form.confirmPassword !== form.password ? (
                        <small id="confirmPassword-error" className="field-error" role="alert">
                          Passwords do not match.
                        </small>
                      ) : (
                        renderError("confirmPassword")
                      )}
                    </div>

                    {/* TERMS AND CONDITIONS */}

                    <div className="account-field">
                      <label className="account-terms">
                        <input
                          id="register-acceptedTerms"
                          type="checkbox"
                          checked={form.acceptedTerms}
                          onChange={updateField("acceptedTerms")}
                          disabled={isLoading}
                          aria-invalid={errorFor("acceptedTerms") ? "true" : "false"}
                        />

                        <span>
                          I agree to the{" "}
                          <Link to="/terms-and-conditions">
                            Terms & Conditions
                          </Link>
                          {" "}and privacy policy.
                        </span>
                      </label>

                      {renderError("acceptedTerms")}
                    </div>

                    {/* API FEEDBACK */}

                    {feedback}

                    {/* SUBMIT BUTTON */}

                    <button
                      type="submit"
                      className="create-account-button"
                      disabled={isLoading}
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
                </>
              )}

            </div>

          </div>

        </section>
      </main>

      <Footer />
    </>
  );
}
