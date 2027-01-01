import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";

import {
  OPEN_SETTINGS_EVENT,
  acceptAll,
  getConsent,
  rejectOptional,
  saveConsent,
} from "../../lib/consent";

import "./CookieConsent.css";

const CATEGORIES = [
  {
    id: "essential",
    title: "Essential",
    text: "Keep you signed in, protect forms from misuse, hold your cart and take payments. The site cannot work without these.",
    locked: true,
  },
  {
    id: "preferences",
    title: "Preferences",
    text: "Remember your light or dark theme, the guides you have seen, and the shop as you last saw it so it opens faster.",
  },
  {
    id: "analytics",
    title: "Analytics",
    text: "Help us see which pages are useful. Uses Google Analytics, and stays off unless you allow it.",
  },
];

// Asks before any optional cookie or storage is used. Shown on the first
// visit and whenever "Cookie settings" in the footer is used.
export default function CookieConsent() {
  const [open, setOpen] = useState(() => getConsent() === null);
  const [customizing, setCustomizing] = useState(false);
  const [choices, setChoices] = useState(() => {
    const saved = getConsent();
    return { preferences: Boolean(saved?.preferences), analytics: Boolean(saved?.analytics) };
  });
  const panelRef = useRef(null);
  const openedFromSettings = useRef(false);
  const titleId = useId();
  const textId = useId();

  useEffect(() => {
    const show = () => {
      const saved = getConsent();
      setChoices({
        preferences: Boolean(saved?.preferences),
        analytics: Boolean(saved?.analytics),
      });
      openedFromSettings.current = true;
      setCustomizing(true);
      setOpen(true);
    };
    window.addEventListener(OPEN_SETTINGS_EVENT, show);
    return () => window.removeEventListener(OPEN_SETTINGS_EVENT, show);
  }, []);

  // Room under the page for the panel, so it never hides the last buttons
  // or the end of the footer.
  useEffect(() => {
    const panel = panelRef.current;
    if (!open || !panel) return undefined;
    const makeRoom = () => {
      document.body.style.paddingBottom = `${panel.offsetHeight + 24}px`;
    };
    makeRoom();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(makeRoom);
    observer?.observe(panel);
    return () => {
      observer?.disconnect();
      document.body.style.paddingBottom = "";
    };
  }, [open]);

  // Move focus into the panel when the visitor opened it themselves.
  useEffect(() => {
    if (open && openedFromSettings.current) panelRef.current?.focus();
  }, [open]);

  if (!open) return null;

  const close = () => {
    setOpen(false);
    setCustomizing(false);
    openedFromSettings.current = false;
  };

  const handleAccept = () => {
    acceptAll();
    close();
  };

  const handleReject = () => {
    rejectOptional();
    close();
  };

  const handleSave = () => {
    saveConsent(choices);
    close();
  };

  return (
    <section
      ref={panelRef}
      className={`jp-consent${customizing ? "" : " is-short"}`}
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
      aria-describedby={textId}
      tabIndex={-1}
      onKeyDown={(event) => {
        // Escape closes only once a choice exists (from settings).
        if (event.key === "Escape" && getConsent() !== null) close();
      }}
    >
      <div className="jp-consent__body">
        <h2 id={titleId} className="jp-consent__title">
          Cookies on JP Smart Tech Labs
        </h2>
        <p id={textId} className="jp-consent__text">
          We use essential cookies to run the shop. With your permission we also
          remember your theme and use Google Analytics. Nothing optional is
          stored until you choose. Read our{" "}
          <Link to="/privacy-policy#cookies" onClick={close}>
            privacy policy
          </Link>
          .
        </p>

        {customizing && (
          <fieldset className="jp-consent__choices">
            <legend className="jp-consent__legend">Choose which cookies to allow</legend>
            {CATEGORIES.map((category) => {
              const inputId = `jp-consent-${category.id}`;
              const checked = category.locked ? true : choices[category.id];
              return (
                <div key={category.id} className="jp-consent__choice">
                  <input
                    id={inputId}
                    type="checkbox"
                    checked={checked}
                    disabled={category.locked}
                    onChange={(event) =>
                      setChoices((previous) => ({
                        ...previous,
                        [category.id]: event.target.checked,
                      }))
                    }
                  />
                  <label htmlFor={inputId}>
                    <span className="jp-consent__choice-title">
                      {category.title}
                      {category.locked && (
                        <span className="jp-consent__always"> (always on)</span>
                      )}
                    </span>
                    <span className="jp-consent__choice-text">{category.text}</span>
                  </label>
                </div>
              );
            })}
          </fieldset>
        )}
      </div>

      <div className="jp-consent__actions">
        <button type="button" className="jp-consent__btn jp-consent__btn--primary" onClick={handleAccept}>
          Accept all
        </button>
        <button type="button" className="jp-consent__btn jp-consent__btn--secondary" onClick={handleReject}>
          Reject optional
        </button>
        {customizing ? (
          <button type="button" className="jp-consent__btn jp-consent__btn--ghost" onClick={handleSave}>
            Save choices
          </button>
        ) : (
          <button
            type="button"
            className="jp-consent__btn jp-consent__btn--ghost"
            aria-expanded="false"
            onClick={() => setCustomizing(true)}
          >
            Customize
          </button>
        )}
      </div>
    </section>
  );
}
