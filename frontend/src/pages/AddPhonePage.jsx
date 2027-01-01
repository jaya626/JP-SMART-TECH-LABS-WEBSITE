import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { LoaderCircle, Phone, UserRound } from "lucide-react";

import Navbar from "../components/layout/Navbar";
import { getProfile, keepProfileInSession, updateProfile } from "../services/accountService";
import { getApiErrorMessage, getAuthSession } from "../services/api";
import { isValidPhone, normalizePhone, PHONE_MESSAGE } from "../utils/phone";
import { getPostLoginPath } from "../utils/postLogin";
import "../styles/create-account.css";

// Google shares a name and email but no phone number, so customers who sign
// in with Google give it here once. Afterwards the page they wanted opens.
export default function AddPhonePage() {
  const navigate = useNavigate();
  const nextPath = getPostLoginPath(useLocation().state?.from, "customer");

  const [checking, setChecking] = useState(true);
  const [name, setName] = useState(() => getAuthSession()?.profile?.full_name?.trim() || "");
  const [askName, setAskName] = useState(name.length < 2);
  const [phone, setPhone] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // The number may already be saved, for example from another device.
  useEffect(() => {
    let active = true;

    getProfile()
      .then((profile) => {
        if (!active) return;
        if (profile?.phone) {
          keepProfileInSession(profile);
          navigate(nextPath, { replace: true });
          return;
        }
        const fullName = profile?.full_name?.trim() || "";
        setName(fullName);
        setAskName(fullName.length < 2);
        setChecking(false);
      })
      .catch(() => active && setChecking(false));

    return () => {
      active = false;
    };
  }, [navigate, nextPath]);

  const save = async (event) => {
    event.preventDefault();
    if (saving) return;

    if (name.trim().length < 2) {
      setError("Please enter your full name.");
      return;
    }
    if (!isValidPhone(phone)) {
      setError(phone.trim() ? PHONE_MESSAGE : "Please enter your phone number.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      await updateProfile({ fullName: name.trim(), phone: normalizePhone(phone) });
      navigate(nextPath, { replace: true });
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, "Unable to save your phone number. Please try again."));
      setSaving(false);
    }
  };

  return (
    <>
      <Navbar />
      <main className="create-account-page">
        <section className="verify-card">
          {checking ? (
            <p role="status">
              <LoaderCircle size={22} className="spin" aria-hidden="true" />
              <span className="sr-only">Loading your account</span>
            </p>
          ) : (
            <>
              <h1>Add your phone number</h1>
              <p>We use it to contact you about your orders and delivery. You only need to do this once.</p>

              <form className="account-form" onSubmit={save} noValidate>
                {askName && (
                  <div className="account-field">
                    <label htmlFor="add-name">Full Name</label>
                    <div className="account-input-wrap">
                      <UserRound size={18} />
                      <input
                        id="add-name"
                        value={name}
                        maxLength={100}
                        autoComplete="name"
                        onChange={(event) => setName(event.target.value)}
                      />
                    </div>
                  </div>
                )}

                <div className="account-field">
                  <label htmlFor="add-phone">Phone Number</label>
                  <div className={`account-input-wrap ${error ? "has-error" : ""}`}>
                    <Phone size={18} />
                    <input
                      id="add-phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      placeholder="98765 43210"
                      maxLength={20}
                      required
                      autoFocus
                      value={phone}
                      aria-invalid={Boolean(error)}
                      aria-describedby="add-phone-hint"
                      onChange={(event) => {
                        setPhone(event.target.value);
                        setError("");
                      }}
                    />
                  </div>
                  <small id="add-phone-hint" className="field-hint">
                    A 10-digit Indian mobile number; +91 is added for you.
                  </small>
                </div>

                {error && <p className="account-message is-error" role="alert">{error}</p>}

                <button type="submit" className="create-account-button" disabled={saving}>
                  {saving ? "Saving..." : "Save and continue"}
                </button>
              </form>
            </>
          )}
        </section>
      </main>
    </>
  );
}
