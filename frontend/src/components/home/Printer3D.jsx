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
          <stop offset="0" stopColor="#ffc23d" />
          <stop offset="1" stopColor="#f08c00" />
        </linearGradient>
      </defs>
      <ellipse cx="200" cy="392" rx="170" ry="18" fill="rgba(23, 24, 28,0.18)" />
      <rect x="40" y="340" width="320" height="44" rx="8" fill="#1b1c1f" />
      <rect x="40" y="338" width="320" height="4" fill="#1e6bff" />
      <rect x="236" y="352" width="78" height="20" rx="3" fill="#06101f" />
      <rect x="244" y="364" width="44" height="4" fill="#ffb000" />
      <rect x="52" y="40" width="14" height="300" fill="url(#ps-frame)" />
      <rect x="334" y="40" width="14" height="300" fill="url(#ps-frame)" />
      <rect x="52" y="34" width="296" height="14" fill="url(#ps-frame)" />
      <rect x="80" y="62" width="240" height="6" rx="3" fill="#c7d0de" />
      <rect x="170" y="54" width="60" height="50" rx="6" fill="#eef2f8" />
      <rect x="170" y="98" width="60" height="5" fill="#1e6bff" />
      <path d="M192 104h16l-8 14z" fill="#d4a243" />
      <path d="M150 262c6-36 2-74 16-116h68c14 42 10 80 16 116z" fill="url(#ps-print)" />
      <rect x="92" y="262" width="216" height="10" rx="2" fill="#b8892c" />
      <rect x="86" y="272" width="228" height="8" rx="2" fill="#2a3446" />
      <circle cx="362" cy="150" r="30" fill="none" stroke="#1e6bff" strokeWidth="16" />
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

    // Wait until the browser is idle so text and buttons render first.
    const idle = window.requestIdleCallback
      ? window.requestIdleCallback(start, { timeout: 2000 })
      : window.setTimeout(start, 400);

    return () => {
      cancelled = true;
      if (window.cancelIdleCallback) window.cancelIdleCallback(idle);
      else window.clearTimeout(idle);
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
