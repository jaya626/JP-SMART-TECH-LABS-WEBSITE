import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CircleCheck } from "lucide-react";

import Navbar from "../components/layout/Navbar";
import { stopOfferEmails } from "../services/accountService";
import { getApiErrorMessage } from "../services/api";
import "../styles/create-account.css";

// Opened from "Stop offer emails" in an offer email; no sign-in needed. It
// asks first, because mail scanners open links on their own.
export default function UnsubscribePage() {
  const [params] = useSearchParams();
  const [state, setState] = useState("ask");
  const [error, setError] = useState("");

  const confirm = async () => {
    setState("busy");
    setError("");
    try {
      await stopOfferEmails(params.get("u") || "", params.get("t") || "");
      setState("done");
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, "Unable to unsubscribe right now. Please try again."));
      setState("ask");
    }
  };

  return (
    <>
      <Navbar />
      <main className="create-account-page">
        <section className="verify-card" aria-live="polite">
          {state === "done" ? (
            <>
              <span className="verify-sent-icon"><CircleCheck size={30} /></span>
              <h1>Offer emails stopped</h1>
              <p>You will still get emails about your orders. You can turn offers back on in My Account, under Notifications.</p>
              <Link to="/" className="create-account-button">Go to home</Link>
            </>
          ) : (
            <>
              <h1>Stop offer emails?</h1>
              <p>We will no longer email you coupons and offers. Emails about your orders continue.</p>
              {error && <p className="account-message" role="alert">{error}</p>}
              <button type="button" className="create-account-button" disabled={state === "busy"} onClick={confirm}>
                {state === "busy" ? "Stopping..." : "Stop offer emails"}
              </button>
            </>
          )}
        </section>
      </main>
    </>
  );
}
