import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  BadgeIndianRupee,
  Box,
  HeartHandshake,
  Layers,
  MapPin,
  MoveVertical,
  Ruler,
  Scissors
} from "lucide-react";
import { PRINT_MATERIALS } from "../../data/printMaterials";
import { COLOURS, TIMELINE, clamp01, createPrintScene, ease, range } from "./printScene";
import "./Hero.css";

const MATERIAL_NAMES = PRINT_MATERIALS.map((m) => m.name).join(", ");

const HIGHLIGHTS = [
  { icon: Scissors, label: "100% custom fit" },
  { icon: BadgeIndianRupee, label: "Zero minimum order" },
  { icon: Layers, label: `${PRINT_MATERIALS.length} tested materials` },
  { icon: HeartHandshake, label: "Supports local makers" }
];

const FEATURES = [
  { icon: MapPin, title: "From our Coimbatore workshop", text: "Printed directly by our own team" },
  { icon: MoveVertical, title: "0.12 mm ultra detail", text: "High-precision layer resolution" },
  { icon: Box, title: "Tested materials", text: MATERIAL_NAMES },
  { icon: Ruler, title: "Live 3D preview", text: "See and price your model before you order" }
];

// Swatches shown while the finished stag changes colour.
const PRINT_COLOURS = [
  { id: "white", hex: "#f4f4f2" },
  { id: "black", hex: "#1c1c1e" },
  { id: "grey", hex: "#8a8f98" },
  { id: "red", hex: "#e53935" },
  { id: "orange", hex: "#ff6a1f" },
  { id: "yellow", hex: "#f5c518" },
  { id: "green", hex: "#2e9e57" },
  { id: "blue", hex: "#2563eb" }
];

// Labels shown around the finished stag at the end of the scroll.
// anchorX/anchorY are points on the stag in photo pixels (see printScene.js);
// labelY is the label's height on an 820 px tall screen.
const CALLOUTS = [
  { id: "svc-print", side: "left", code: "SVC-01 · SERVICE", title: "3D MODEL PRINTING", subtitle: "STL & CAD to real parts", to: "/services/3d-model-printing", anchorX: 1178, anchorY: 722, labelY: 195 },
  { id: "svc-proto", side: "left", code: "SVC-02 · SERVICE", title: "ENGINEERING PROTOTYPING", subtitle: "Fit, form & functional testing", to: "/services/engineering-prototyping", anchorX: 1117, anchorY: 734, labelY: 315 },
  { id: "svc-bulk", side: "left", code: "SVC-03 · SERVICE", title: "BULK ORDERS (20+)", subtitle: "Batch pricing & GST invoices", to: "/bulk-order", anchorX: 1088, anchorY: 815, labelY: 435 },
  { id: "svc-mat", side: "left", code: "SVC-04 · SERVICE", title: "MATERIALS CONSULTING", subtitle: MATERIAL_NAMES, to: "/materials", anchorX: 1135, anchorY: 893, labelY: 555 },
  { id: "svc-quote", side: "left", code: "SVC-05 · SERVICE", title: "INSTANT STL QUOTES", subtitle: "Upload STL & price online", to: "/customize", anchorX: 1160, anchorY: 950, labelY: 665 },
  { id: "prod-decor", side: "right", code: "PROD-01 · PRODUCT", title: "HOME DECOR & VASES", subtitle: "Spiral vases, planters & coasters", to: "/shop?category=home-decor", anchorX: 1434, anchorY: 722, labelY: 195 },
  { id: "prod-desk", side: "right", code: "PROD-02 · PRODUCT", title: "DESK & OFFICE", subtitle: "Organizers, phone & headphone stands", to: "/shop?category=desk-office-accessories", anchorX: 1497, anchorY: 736, labelY: 315 },
  { id: "prod-lighting", side: "right", code: "PROD-03 · PRODUCT", title: "LIGHTING & LAMPS", subtitle: "3D moon lamps & photo lithophanes", to: "/shop?category=lighting", anchorX: 1523, anchorY: 815, labelY: 435 },
  { id: "prod-utility", side: "right", code: "PROD-04 · PRODUCT", title: "ORGANIZERS & UTILITY", subtitle: "Cable clips, hooks & keychains", to: "/shop?category=organizers-utility", anchorX: 1474, anchorY: 893, labelY: 555 },
  { id: "prod-hobby", side: "right", code: "PROD-05 · PRODUCT", title: "TOYS, GAMES & HOBBY", subtitle: "Chess sets, gears & FPV drone guards", to: "/shop?category=toys-games-hobby", anchorX: 1455, anchorY: 950, labelY: 665 }
];

const SCRAMBLE_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#/-";

// Reveals a label letter by letter, with random characters for the rest.
function scrambleText(target, ratio, seed) {
  if (ratio >= 0.99) return target;
  if (ratio <= 0.02) return "";
  const revealed = Math.floor(target.length * ratio);
  let out = "";
  for (let i = 0; i < target.length; i++) {
    const ch = target[i];
    if (ch === " ") out += " ";
    else if (i < revealed) out += ch;
    else {
      const idx = Math.floor(Math.abs(Math.sin((i + 1) * 19.3 + seed * 47.7)) * SCRAMBLE_CHARS.length) % SCRAMBLE_CHARS.length;
      out += SCRAMBLE_CHARS[idx];
    }
  }
  return out;
}

const BASE = import.meta.env.BASE_URL;

const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// Home page hero: a photo of the workshop printer. As the visitor scrolls,
// the printer prints a stag layer by layer, the stag changes colour, and
// labels for our services and product ranges appear around it.
function Hero() {
  const wrapperRef = useRef(null);
  const canvasRef = useRef(null);
  const overlayRef = useRef(null);
  const copyRef = useRef(null);
  const layersRef = useRef(null);
  const coloursRef = useRef(null);
  const calloutsRef = useRef(null);
  const [reduced] = useState(prefersReducedMotion);

  useEffect(() => {
    const wrapper = wrapperRef.current;
    const canvas = canvasRef.current;
    const overlay = overlayRef.current;
    const copy = copyRef.current;
    const callouts = calloutsRef.current;
    if (!wrapper || !canvas || !overlay || !copy || !callouts) return undefined;

    const scrim = callouts.querySelector(".print-hero-scrim");
    const labels = Array.from(callouts.querySelectorAll(".exploded-label-node"));
    const titles = labels.map((l) => l.querySelector(".exploded-label-title"));
    const groups = Array.from(callouts.querySelectorAll("g"));
    const swatches = Array.from(coloursRef.current?.querySelectorAll("i") ?? []);

    let scene = null;
    let alive = true;
    let visible = true;
    let rafId = 0;
    let last = 0;
    let current = -1;
    let velocity = 0;

    const note = (el, p, t) => {
      if (!el) return;
      const o = ease(range(p, t[0], t[1])) * (1 - ease(range(p, t[2], t[3])));
      el.style.opacity = String(o);
      el.style.visibility = o > 0.01 ? "visible" : "hidden";
      el.style.translate = `0 ${(p < t[2] ? 1 - o : o - 1) * 34}px`;
    };

    const scrollTarget = () => {
      const maxScroll = Math.max(wrapper.offsetHeight - window.innerHeight, 1);
      return clamp01(-wrapper.getBoundingClientRect().top / maxScroll);
    };

    // Text, lines and labels follow the same scroll value as the photo.
    const layout = (p) => {
      const out = ease(range(p, ...TIMELINE.heroOut));
      copy.style.opacity = String(1 - out);
      copy.style.visibility = out > 0.98 ? "hidden" : "visible";
      copy.style.transform = `translate(-50%, calc(-50% - ${out * 46}px))`;
      overlay.style.opacity = String(0.62 * (1 - out));

      note(layersRef.current, p, TIMELINE.noteLayers);
      note(coloursRef.current, p, TIMELINE.noteColours);
      let active = "orange";
      for (const [name, a, b] of COLOURS) if (p > (a + b) / 2) active = name;
      swatches.forEach((sw) => sw.classList.toggle("on", sw.dataset.colour === active));

      const line = ease(range(p, ...TIMELINE.lines));
      callouts.style.visibility = line > 0.02 ? "visible" : "hidden";
      if (scrim) scrim.style.opacity = String(line);
      if (line <= 0.02 || !scene) return;

      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      const progress = range(p, ...TIMELINE.labels);
      CALLOUTS.forEach((c, i) => {
        const [ax, ay] = scene.project(c.anchorX, c.anchorY);
        const left = c.side === "left";
        const ly = (c.labelY / 820) * h;
        const endX = left ? w * 0.035 + 250 : w * 0.965 - 250;
        const elbowX = endX + (ax - endX) * 0.32;
        const [dot, path] = Array.from(groups[i].children);
        dot.setAttribute("cx", String(ax));
        dot.setAttribute("cy", String(ay));
        dot.setAttribute("opacity", String(line));
        path.setAttribute("d", `M ${ax} ${ay} L ${elbowX} ${ly} L ${endX} ${ly}`);
        path.setAttribute("stroke-dashoffset", String(1 - line));
        const r = clamp01((progress - i * 0.03) * 1.45);
        labels[i].style.opacity = String(clamp01(r * 1.4));
        labels[i].style.pointerEvents = r > 0.35 ? "auto" : "none";
        labels[i].style.transform = `translateY(-50%) translateX(${(1 - r) * (left ? -14 : 14)}px)`;
        if (titles[i]) titles[i].textContent = scrambleText(c.title, r, i + p * 6) || c.title;
      });
    };

    const tick = (now) => {
      rafId = requestAnimationFrame(tick);
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      if (!scene || !visible) return;
      const target = scrollTarget();
      const before = current;
      if (current < 0) current = target;
      else {
        // Critically damped spring: starts and stops gently, never overshoots.
        const w = 6.5;
        const x = current - target;
        const e = Math.exp(-w * dt);
        const v = (velocity + w * x) * dt;
        current = clamp01(target + (x + v) * e);
        velocity = (velocity - w * v) * e;
        if (Math.abs(current - target) < 0.00005 && Math.abs(velocity) < 0.0005) {
          current = target;
          velocity = 0;
        }
      }
      // Once the print is finished nothing moves by itself, so only redraw on scroll.
      if (current === before && current > TIMELINE.print[1] + 0.1) return;
      scene.draw(current, dt);
      layout(current);
    };

    const still = () => {
      scene?.draw(1, 0);
      callouts.style.visibility = "hidden";
    };

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
    });
    io.observe(wrapper);

    const ro = new ResizeObserver(() => {
      if (!scene) return;
      scene.resize();
      if (reduced) still();
      else {
        scene.draw(Math.max(current, 0), 0);
        layout(Math.max(current, 0));
      }
    });
    ro.observe(canvas);

    createPrintScene(canvas, BASE)
      .then((s) => {
        if (!alive) return;
        scene = s;
        if (reduced) still();
        else rafId = requestAnimationFrame(tick);
        canvas.style.opacity = "1";
      })
      .catch((err) => {
        // The photo underneath stays visible, so the page still looks right.
        if (import.meta.env.DEV) console.error("Hero animation could not start:", err);
      });

    return () => {
      alive = false;
      cancelAnimationFrame(rafId);
      io.disconnect();
      ro.disconnect();
    };
  }, [reduced]);

  return (
    <>
      <section
        ref={wrapperRef}
        className={`exploded-hero-wrapper${reduced ? " is-still" : ""}`}
        aria-labelledby="hero-title"
      >
        <div className="exploded-hero-sticky">
          {/* The real desk photo; the canvas prints the stag on it as you scroll. */}
          <img
            src={`${BASE}hero-print/${reduced ? "end" : "start"}.webp`}
            alt="3D printer on a studio desk in our Coimbatore workshop"
            className="print-hero-photo"
            fetchPriority="high"
          />
          <canvas ref={canvasRef} className="print-hero-photo print-hero-canvas" aria-hidden="true" />

          <div ref={overlayRef} className="landing-hero-overlay" style={{ opacity: 0.62 }} aria-hidden="true" />

          <div ref={copyRef} className="exploded-hero-center">
            <h1 className="hero-title exploded-title" id="hero-title">
              Precision by Tech.
              <span className="hero-title-accent">Made by Us.</span>
            </h1>

            <p className="exploded-subtitle">
              Custom 3D printing and smart products, directly from our Coimbatore
              workshop to your doorstep.
            </p>

            <ul className="exploded-highlights">
              {HIGHLIGHTS.map(({ icon: Icon, label }) => (
                <li key={label}>
                  <Icon size={15} aria-hidden="true" />
                  {label}
                </li>
              ))}
            </ul>

            <div className="hero-buttons">
              <Link to="/customize" className="hero-primary-btn">
                Upload STL / price print <ArrowRight size={16} aria-hidden="true" />
              </Link>
              <Link to="/about" className="hero-secondary-btn">
                About our workshop
              </Link>
            </div>
          </div>

          <div ref={layersRef} className="print-hero-note" aria-hidden="true">
            <h2>Built layer by layer</h2>
            <p>As fine as 0.12 mm, printed by our own team in Coimbatore.</p>
          </div>
          <div ref={coloursRef} className="print-hero-note" aria-hidden="true">
            <h2>In the colour you want</h2>
            <p>Same print, different filament. Choose from {PRINT_COLOURS.length} colours.</p>
            <div className="print-hero-swatches">
              {PRINT_COLOURS.map((c) => (
                <i key={c.id} data-colour={c.id} style={{ background: c.hex }} />
              ))}
            </div>
          </div>

          {/* Leader lines and labels around the finished stag */}
          <div ref={calloutsRef} className="exploded-callouts-layer" style={{ visibility: "hidden" }}>
            <div className="print-hero-scrim" aria-hidden="true" />
            <svg className="exploded-leaders-svg" aria-hidden="true">
              {CALLOUTS.map((c) => (
                <g key={c.id}>
                  <circle r={4} fill="#ff6a1f" />
                  <path
                    fill="none"
                    stroke="rgba(244, 181, 154, 0.78)"
                    strokeWidth={1.35}
                    pathLength={1}
                    strokeDasharray={1}
                    strokeDashoffset={1}
                  />
                </g>
              ))}
            </svg>

            {CALLOUTS.map((c) => (
              <Link
                key={c.id}
                to={c.to}
                aria-label={`${c.title}: ${c.subtitle}`}
                className={`exploded-label-node exploded-label-${c.side}`}
                style={{ top: `${(c.labelY / 820) * 100}%`, opacity: 0 }}
              >
                <span className="exploded-label-code">{c.code}</span>
                <strong className="exploded-label-title">{c.title}</strong>
                <span className="exploded-label-sub">{c.subtitle}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="hero-features" aria-label="Why print with us">
        <ul className="hero-features-list">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <li key={title}>
              <Icon size={26} strokeWidth={1.6} aria-hidden="true" />
              <span>
                <strong>{title}</strong>
                <small>{text}</small>
              </span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

export default Hero;
