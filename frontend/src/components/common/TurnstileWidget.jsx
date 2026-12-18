import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";

// Cloudflare Turnstile bot check, shared by the login and sign-up pages.
// Renders nothing when VITE_TURNSTILE_SITE_KEY is not set, so the page never
// shows a check that is not really running.
export const TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY || "";

const SCRIPT_ID = "turnstile-script";
const SCRIPT_SRC =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

const TurnstileWidget = forwardRef(function TurnstileWidget({ onToken }, ref) {
  const boxRef = useRef(null);
  const widgetId = useRef(null);
  const onTokenRef = useRef(onToken);

  useEffect(() => {
    onTokenRef.current = onToken;
  }, [onToken]);

  // Tokens are single use: the page resets the widget after each attempt.
  useImperativeHandle(ref, () => ({
    reset() {
      onTokenRef.current?.("");
      if (widgetId.current !== null && window.turnstile) {
        window.turnstile.reset(widgetId.current);
      }
    },
  }));

  useEffect(() => {
    if (!TURNSTILE_SITE_KEY || !boxRef.current) return undefined;

    let script;

    const renderWidget = () => {
      if (!window.turnstile || widgetId.current !== null || !boxRef.current) return;

      widgetId.current = window.turnstile.render(boxRef.current, {
        sitekey: TURNSTILE_SITE_KEY,
        callback: (token) => onTokenRef.current?.(token),
        "expired-callback": () => onTokenRef.current?.(""),
        "error-callback": () => onTokenRef.current?.(""),
        theme: document.documentElement.dataset.theme === "dark" ? "dark" : "light",
      });
    };

    if (window.turnstile) {
      renderWidget();
    } else {
      script = document.getElementById(SCRIPT_ID);

      if (!script) {
        script = document.createElement("script");
        script.id = SCRIPT_ID;
        script.src = SCRIPT_SRC;
        script.async = true;
        script.defer = true;
        document.head.appendChild(script);
      }

      script.addEventListener("load", renderWidget);
    }

    return () => {
      script?.removeEventListener("load", renderWidget);

      if (widgetId.current !== null && window.turnstile) {
        window.turnstile.remove(widgetId.current);
      }
      widgetId.current = null;
    };
  }, []);

  if (!TURNSTILE_SITE_KEY) return null;

  return (
    <div className="turnstile-container">
      <div ref={boxRef} />
    </div>
  );
});

export default TurnstileWidget;
