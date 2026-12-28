import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CircleAlert, LoaderCircle } from "lucide-react";

import "../styles/create-account.css";

import {
  clearAuthSession,
  getApiErrorMessage,
  getHomePathForRole,
  isCompleteSignIn,
  saveAuthSession,
  usesSellerPortal,
} from "../services/api";
import {
  completeGoogleSignIn,
  takeGoogleSignInState,
} from "../services/authService";

// ==========================================
// /auth/callback — Google sends the user back here.
// The code in the address works once and only together with the
// verifier saved in this tab when sign-in started.
// ==========================================

const MAX_FLOW_AGE_MS = 10 * 60 * 1000;

// Supabase reports errors in the query string or the fragment.
const readCallbackParams = () => {
  const query = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const pick = (key) => query.get(key) || hash.get(key) || "";

  return {
    code: pick("code"),
    error: pick("error"),
    errorDescription: pick("error_description"),
  };
};

const friendlyProviderError = (error, description) => {
  if (error === "access_denied") {
    return "Google sign-in was cancelled.";
  }

  return description
    ? `Google sign-in failed: ${description.replace(/\+/g, " ")}`
    : "Google sign-in failed. Please try again.";
};

// Only same-site paths, never another origin.
const safePath = (path) =>
  typeof path === "string" && path.startsWith("/") && !path.startsWith("//")
    ? path
    : null;

export default function AuthCallbackPage() {
  const navigate = useNavigate();
  const attempted = useRef(false);
  const [error, setError] = useState("");
  const [isSellerFlow, setIsSellerFlow] = useState(false);

  useEffect(() => {
    if (attempted.current) return;
    attempted.current = true;

    const { code, error: providerError, errorDescription } = readCallbackParams();
    const state = takeGoogleSignInState();

    // Remove the one-time code from the address bar and history.
    window.history.replaceState(window.history.state, "", "/auth/callback");

    setIsSellerFlow(state?.accountType === "seller");

    if (providerError) {
      setError(friendlyProviderError(providerError, errorDescription));
      return;
    }

    if (
      !code ||
      !state?.codeVerifier ||
      Date.now() - Number(state.startedAt || 0) > MAX_FLOW_AGE_MS
    ) {
      setError(
        "This sign-in link has expired or was opened in a different tab. Please start again."
      );
      return;
    }

    completeGoogleSignIn({
      code,
      codeVerifier: state.codeVerifier,
      accountType: state.accountType || "customer",
      remember: Boolean(state.remember),
    })
      .then((result) => {
        if (!isCompleteSignIn(result)) {
          throw new Error("Invalid authentication response from server.");
        }
        const { profile } = result;

        clearAuthSession({ silent: true });
        saveAuthSession(result, { remember: Boolean(state.remember) });

        const requested = safePath(state.from);
        const isSellerPath = requested?.startsWith("/seller");
        const destination =
          requested && isSellerPath === usesSellerPortal(profile.role)
            ? requested
            : getHomePathForRole(profile.role);

        navigate(destination, { replace: true });
      })
      .catch((requestError) => {
        clearAuthSession();
        setError(getApiErrorMessage(requestError));
      });
  }, [navigate]);

  return (
    <main className="create-account-page">
      <section className="verify-card" aria-live="polite">
        {error ? (
          <>
            <span className="verify-sent-icon is-error">
              <CircleAlert size={30} />
            </span>
            <h2>Couldn't sign you in</h2>
            <p className="account-message is-error" role="alert">{error}</p>

            <Link
              to="/login"
              replace
              // Opens the login page on the seller tab.
              state={isSellerFlow ? { from: { pathname: "/seller" } } : undefined}
              className="create-account-button"
            >
              Back to login
            </Link>
          </>
        ) : (
          <>
            <span className="verify-sent-icon is-pending">
              <LoaderCircle size={30} className="spin" />
            </span>
            <h2>Signing you in…</h2>
            <p>Finishing Google sign-in. This only takes a moment.</p>
          </>
        )}
      </section>
    </main>
  );
}
