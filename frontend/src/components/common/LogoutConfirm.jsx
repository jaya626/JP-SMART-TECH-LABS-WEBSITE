import { useEffect, useRef } from "react";
import { LogOut } from "lucide-react";

import "./LogoutConfirm.css";

// The same "Log out?" confirmation for every role and every logout button.
export default function LogoutConfirm({ open, busy = false, error = "", accountLabel = "your account", onCancel, onConfirm }) {
  const cancelRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    cancelRef.current?.focus();

    const onKey = (event) => {
      if (event.key === "Escape" && !busy) onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, busy, onCancel]);

  if (!open) return null;

  return (
    <div className="logout-confirm-overlay" onClick={() => !busy && onCancel()}>
      <div
        className="logout-confirm-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="logout-confirm-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="logout-confirm-icon" aria-hidden="true">
          <LogOut size={26} />
        </div>

        <h2 id="logout-confirm-title">Log out?</h2>
        <p>You will be signed out of {accountLabel} on this device.</p>

        {error && <p className="logout-confirm-error" role="alert">{error}</p>}

        <div className="logout-confirm-actions">
          <button ref={cancelRef} type="button" className="logout-confirm-cancel" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button type="button" className="logout-confirm-ok" onClick={onConfirm} disabled={busy}>
            <LogOut size={16} aria-hidden="true" />
            {busy ? "Logging out..." : "Log out"}
          </button>
        </div>
      </div>
    </div>
  );
}
