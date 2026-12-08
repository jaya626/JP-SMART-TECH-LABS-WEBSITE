import { useEffect } from "react";
import { AlertCircle, CheckCircle, Loader2, RefreshCw } from "lucide-react";

// Loading / error block for a seller page or section.
export function SellerLoading({ label = "Loading..." }) {
  return (
    <div className="seller-state" role="status">
      <Loader2 size={28} className="seller-spin" />
      <p>{label}</p>
    </div>
  );
}

export function SellerError({ message, onRetry }) {
  return (
    <div className="seller-state error" role="alert">
      <AlertCircle size={28} />
      <p>{message}</p>
      {onRetry && (
        <button type="button" onClick={onRetry}>
          <RefreshCw size={15} /> Try Again
        </button>
      )}
    </div>
  );
}

// Toast-style notice that hides itself after a few seconds.
// notice: { type: "success" | "error", text } or null
export function SellerNotice({ notice, onClose, timeout = 4000 }) {
  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(onClose, notice.type === "error" ? timeout * 1.5 : timeout);
    return () => clearTimeout(timer);
  }, [notice, onClose, timeout]);

  if (!notice) return null;

  return (
    <div
      className={`seller-toast ${notice.type}`}
      role={notice.type === "error" ? "alert" : "status"}
    >
      {notice.type === "error" ? <AlertCircle size={17} /> : <CheckCircle size={17} />}
      <span>{notice.text}</span>
      <button type="button" onClick={onClose} aria-label="Dismiss">×</button>
    </div>
  );
}
