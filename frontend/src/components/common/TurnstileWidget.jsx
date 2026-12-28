import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";

// Cloudflare Turnstile bot check, shared by the login and sign-up pages.
// Renders nothing when VITE_TURNSTILE_SITE_KEY is not set, so the page never
// shows a check that is not really running.
export const TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY || "";

const SCRIPT_ID = "turnstile-script";
const SCRIPT_SRC =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

// How long to wait for Cloudflare's script before saying it is blocked.
const LOAD_TIMEOUT_MS = 15000;

// Adds Cloudflare's script once; a retry after a failed load adds it again.
const loadScript = ({ fresh = false } = {}) => {
  let script = document.getElementById(SCRIPT_ID);

  if (script && fresh && !window.turnstile) {
    script.remove();
    script = null;
  }

  if (!script) {
    script = document.createElement("script");
    script.id = SCRIPT_ID;
    script.src = SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    document.head.appendChild(script);
  }

  return script;
};

// status: "loading" until the check is shown, "ready" while it runs or once
// passed, "error" when it could not load or failed. On error the visitor sees
// what to do and a "try again" button, instead of an empty gap.
const TurnstileWidget = forwardRef(function TurnstileWidget({ onToken }, ref) {
  const boxRef = useRef(null);
  const widgetId = useRef(null);
  const onTokenRef = useRef(onToken);
  const [status, setStatus] = useState("loading");
  const [attempt, setAttempt] = useState(0);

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

    let cancelled = false;
    let script;
    let timer;

    const fail = () => {
      if (cancelled) return;
      onTokenRef.current?.("");
      setStatus("error");
    };

    const renderWidget = () => {
      if (cancelled || !window.turnstile || widgetId.current !== null || !boxRef.current) return;

      try {
        widgetId.current = window.turnstile.render(boxRef.current, {
          sitekey: TURNSTILE_SITE_KEY,
          callback: (token) => {
            setStatus("ready");
            onTokenRef.current?.(token);
          },
          "expired-callback": () => onTokenRef.current?.(""),
          "error-callback": () => {
            fail();
            // Handled here: Turnstile does not keep retrying on its own.
            return true;
          },
          theme: document.documentElement.dataset.theme === "dark" ? "dark" : "light",
        });
        setStatus("ready");
      } catch {
        fail();
      }
    };

    setStatus("loading");

    if (window.turnstile) {
      renderWidget();
    } else {
      script = loadScript({ fresh: attempt > 0 });
      script.addEventListener("load", renderWidget);
      script.addEventListener("error", fail);
      timer = window.setTimeout(() => {
        if (!window.turnstile) fail();
      }, LOAD_TIMEOUT_MS);
    }

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      script?.removeEventListener("load", renderWidget);
      script?.removeEventListener("error", fail);

      if (widgetId.current !== null && window.turnstile) {
        window.turnstile.remove(widgetId.current);
      }
      widgetId.current = null;
    };
  }, [attempt]);

  const retry = useCallback(() => {
    onTokenRef.current?.("");

    if (widgetId.current !== null && window.turnstile) {
      setStatus("ready");
      window.turnstile.reset(widgetId.current);
      return;
    }

    // The script never loaded: start again from scratch.
    setAttempt((value) => value + 1);
  }, []);

  if (!TURNSTILE_SITE_KEY) return null;

  return (
    <div className="turnstile-container" data-status={status}>
      <div ref={boxRef} />

      {status === "error" && (
        <p className="turnstile-error" role="alert">
          The security check couldn&apos;t finish. If you opened this page inside
          Instagram, Facebook or another app, open it in Chrome or your usual
          browser. Otherwise check your connection or ad blocker, then{" "}
          <button type="button" className="turnstile-retry" onClick={retry}>
            try again
          </button>
          .
        </p>
      )}
    </div>
  );
});

export default TurnstileWidget;
