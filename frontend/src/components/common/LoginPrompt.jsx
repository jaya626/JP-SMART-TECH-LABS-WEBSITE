import { useEffect, useRef } from "react";
import { Heart, LogIn, ShoppingCart, X } from "lucide-react";
import "./LoginPrompt.css";

// Small dialog shown when a signed-out visitor tries something that needs an
// account (wishlist, cart). Nothing happens until they choose "Log in".
function LoginPrompt({ open, action = "continue", onClose, onLogin }) {
  // Wording and icon follow what the visitor was trying to do.
  const isWishlist = /wishlist/i.test(action);
  const Icon = isWishlist ? Heart : ShoppingCart;
  const reason = isWishlist
    ? "Sign in to your customer account to save favourites to your wishlist."
    : "Sign in to your customer account to add products to your cart and keep it across devices.";

  const loginRef = useRef(null);
  const previousFocusRef = useRef(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return undefined;

    previousFocusRef.current = document.activeElement;
    loginRef.current?.focus();

    const onKey = (event) => {
      if (event.key === "Escape") onCloseRef.current?.();
    };
    document.addEventListener("keydown", onKey);

    return () => {
      document.removeEventListener("keydown", onKey);
      previousFocusRef.current?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="login-prompt-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="login-prompt" role="dialog" aria-modal="true" aria-labelledby="login-prompt-title">
        <button type="button" className="login-prompt-close" onClick={onClose} aria-label="Close">
          <X size={18} />
        </button>
        <span className="login-prompt-icon" aria-hidden="true">
          <Icon size={22} />
        </span>
        <h2 id="login-prompt-title">Log in to {action}</h2>
        <p>{reason}</p>
        <div className="login-prompt-actions">
          <button type="button" className="login-prompt-secondary" onClick={onClose}>
            Not now
          </button>
          <button type="button" className="login-prompt-primary" onClick={onLogin} ref={loginRef}>
            <LogIn size={17} /> Log in
          </button>
        </div>
      </div>
    </div>
  );
}

export default LoginPrompt;
