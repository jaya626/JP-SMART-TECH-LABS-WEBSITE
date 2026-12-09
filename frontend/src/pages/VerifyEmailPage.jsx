import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  CircleCheck,
  CircleAlert,
  LoaderCircle,
  Mail,
  LockKeyhole,
  ArrowRight,
} from "lucide-react";

import "../styles/create-account.css";

import {
  clearAuthSession,
  getApiErrorMessage,
  saveAuthSession,
} from "../services/api";
import {
  resendVerificationEmail,
  verifyEmail,
} from "../services/authService";

// ==========================================
// /verify-email?token=...&type=signup
// The token in the emailed link works once, so it is sent exactly once
// (React's development double-render must not spend it twice).
// ==========================================

const REDIRECT_DELAY_MS = 2500;

export default function VerifyEmailPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") || "";
  const type = searchParams.get("type") || "";

  const [status, setStatus] = useState(token ? "verifying" : "error");
  const [message, setMessage] = useState(
    token ? "" : "This verification link is incomplete. Please use the link from your email."
  );
  const [greetingName, setGreetingName] = useState("");
  const attempted = useRef(false);

  // Request-a-new-link form.
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [resendState, setResendState] = useState({ loading: false, text: "", ok: false });

  useEffect(() => {
    if (!token || attempted.current) return undefined;

    attempted.current = true;
    let redirectTimer;

    verifyEmail({ token, type: type === "signup" ? type : undefined })
      .then(({ user, profile, session }) => {
        if (!user || !profile || !session?.access_token || !session?.refresh_token) {
          throw new Error("Invalid response from server.");
        }

        clearAuthSession();
        saveAuthSession({ session, user, profile }, { remember: false });

        setGreetingName(String(profile.full_name || "").split(" ")[0]);
        setStatus("success");

        // Remove the spent token from the address bar and history.
        window.history.replaceState(window.history.state, "", "/verify-email");

        redirectTimer = setTimeout(
          () => navigate("/customer-account", { replace: true }),
          REDIRECT_DELAY_MS
        );
      })
      .catch((error) => {
        setStatus("error");
        setMessage(getApiErrorMessage(error));
      });

    return () => clearTimeout(redirectTimer);
  }, [token, type, navigate]);

  const handleResend = async (event) => {
    event.preventDefault();

    if (resendState.loading) return;

    if (!email.trim() || !password) {
      setResendState({ loading: false, ok: false, text: "Enter your email and the password you signed up with." });
      return;
    }

    setResendState({ loading: true, text: "", ok: false });

    try {
      const text = await resendVerificationEmail({
        email: email.trim().toLowerCase(),
        password,
      });

      setPassword("");
      setResendState({ loading: false, ok: true, text });
    } catch (error) {
      setResendState({ loading: false, ok: false, text: getApiErrorMessage(error) });
    }
  };

  return (
    <main className="create-account-page">
      <section className="verify-card" aria-live="polite">

        {status === "verifying" && (
          <>
            <span className="verify-sent-icon is-pending">
              <LoaderCircle size={30} className="spin" />
            </span>
            <h2>Verifying your email…</h2>
            <p>This only takes a moment.</p>
          </>
        )}

        {status === "success" && (
          <>
            <span className="verify-sent-icon">
              <CircleCheck size={30} />
            </span>
            <span className="account-eyebrow">EMAIL VERIFIED</span>
            <h2>Welcome{greetingName ? `, ${greetingName}` : ""}!</h2>
            <p>Your account is active and you're signed in. Taking you to your account…</p>

            <Link to="/customer-account" replace className="create-account-button">
              Go to my account
              <ArrowRight size={18} />
            </Link>
          </>
        )}

        {status === "error" && (
          <>
            <span className="verify-sent-icon is-error">
              <CircleAlert size={30} />
            </span>
            <h2>We couldn't verify your email</h2>
            <p className="account-message is-error" role="alert">{message}</p>

            <p>
              Already verified? <Link to="/login">Log in</Link>. Otherwise,
              request a new link below.
            </p>

            <form className="account-form" onSubmit={handleResend} noValidate>
              <div className="account-field">
                <label htmlFor="resend-email">Email Address</label>
                <div className="account-input-wrap">
                  <Mail size={18} />
                  <input
                    id="resend-email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    disabled={resendState.loading}
                    maxLength={254}
                  />
                </div>
              </div>

              <div className="account-field">
                <label htmlFor="resend-password">Password you signed up with</label>
                <div className="account-input-wrap">
                  <LockKeyhole size={18} />
                  <input
                    id="resend-password"
                    type="password"
                    autoComplete="current-password"
                    placeholder="Your password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    disabled={resendState.loading}
                    maxLength={128}
                  />
                </div>
              </div>

              {resendState.text && (
                <p
                  className={`account-message ${resendState.ok ? "is-success" : "is-error"}`}
                  role={resendState.ok ? "status" : "alert"}
                >
                  {resendState.text}
                </p>
              )}

              <button
                type="submit"
                className="create-account-button"
                disabled={resendState.loading}
              >
                {resendState.loading ? "Sending..." : "Send a new link"}
              </button>
            </form>

            <p className="account-login">
              Forgot your password? <Link to="/forgot-password">Reset it</Link>
            </p>
          </>
        )}

      </section>
    </main>
  );
}
