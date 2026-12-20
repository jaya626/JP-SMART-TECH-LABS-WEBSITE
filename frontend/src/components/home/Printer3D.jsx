import { useEffect, useRef, useState } from "react";

// Lightweight drawing shown at once; the live 3D printer (three.js) fades
// in over it after the page has loaded, so it never slows the first paint.
function PrinterSketch() {
  return (
    <svg className="printer3d-sketch" viewBox="0 0 400 420" aria-hidden="true">
      <defs>
        <linearGradient id="ps-frame" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#4a4c52" />
          <stop offset="1" stopColor="#232428" />
        </linearGradient>
        <linearGradient id="ps-print" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#ff7a33" />
          <stop offset="1" stopColor="#e84a00" />
        </linearGradient>
      </defs>
      <ellipse cx="200" cy="392" rx="170" ry="16" fill="rgba(23, 24, 28, 0.18)" />
      <rect x="40" y="334" width="320" height="52" rx="12" fill="#2a2c31" />
      <rect x="120" y="364" width="150" height="3" rx="1.5" fill="#ff5500" />
      <rect x="282" y="318" width="62" height="40" rx="6" fill="#16181c" />
      <rect x="290" y="326" width="46" height="24" rx="3" fill="#ff5500" opacity="0.5" />
      <rect x="60" y="40" width="18" height="294" rx="5" fill="url(#ps-frame)" />
      <rect x="322" y="40" width="18" height="294" rx="5" fill="url(#ps-frame)" />
      <rect x="60" y="30" width="280" height="18" rx="5" fill="url(#ps-frame)" />
      <rect x="78" y="190" width="244" height="16" rx="4" fill="#4a4e55" />
      <rect x="170" y="168" width="60" height="64" rx="8" fill="#232529" />
      <rect x="174" y="172" width="52" height="56" rx="6" fill="#ff5a1a" />
      <circle cx="200" cy="200" r="15" fill="#17181b" />
      <path d="M196 232h8l-4 8z" fill="#d0a24c" />
      <path d="M160 316c6-24 2-46 14-70h52c12 24 8 46 14 70z" fill="url(#ps-print)" />
      <rect x="84" y="316" width="232" height="8" rx="2" fill="#1c1d20" />
      <circle cx="372" cy="150" r="30" fill="none" stroke="#ff5500" strokeWidth="18" />
    </svg>
  );
}

const supportsWebGL = () => {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(window.WebGLRenderingContext && (canvas.getContext("webgl2") || canvas.getContext("webgl")));
  } catch {
    return false;
  }
};

function Printer3D() {
  const mountRef = useRef(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount || !supportsWebGL()) return undefined;

    let cancelled = false;
    let api = null;
    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    const start = () => {
      import("./printerScene")
        .then(({ createPrinterScene }) => {
          if (cancelled) return;
          api = createPrinterScene(mount, {
            reducedMotion,
            onReady: () => !cancelled && setReady(true),
          });
        })
        .catch(() => {
          // Keep the drawing if the 3D scene cannot load.
        });
    };

    // Build the scene only once it is near the screen (on phones it sits
    // below the fold) and the page has finished loading, then when the
    // browser is idle, so text and buttons are ready first.
    let idle = null;
    let observer = null;
    const scheduleStart = () => {
      if (cancelled || idle !== null) return;
      idle = window.requestIdleCallback
        ? window.requestIdleCallback(start, { timeout: 3000 })
        : window.setTimeout(start, 400);
    };
    const whenLoaded = () => {
      if (document.readyState === "complete") scheduleStart();
      else window.addEventListener("load", scheduleStart, { once: true });
    };

    if ("IntersectionObserver" in window) {
      observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            observer.disconnect();
            whenLoaded();
          }
        },
        { rootMargin: "200px 0px" }
      );
      observer.observe(mount);
    } else {
      whenLoaded();
    }

    return () => {
      cancelled = true;
      observer?.disconnect();
      window.removeEventListener("load", scheduleStart);
      if (idle !== null) {
        if (window.cancelIdleCallback) window.cancelIdleCallback(idle);
        else window.clearTimeout(idle);
      }
      api?.dispose();
    };
  }, []);

  return (
    <div className={`printer3d ${ready ? "is-ready" : ""}`}>
      <PrinterSketch />
      <div ref={mountRef} className="printer3d-canvas" />
    </div>
  );
}

export default Printer3D;
