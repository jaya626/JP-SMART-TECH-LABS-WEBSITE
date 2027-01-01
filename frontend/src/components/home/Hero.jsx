import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  BadgeIndianRupee,
  Box,
  ChevronRight,
  HeartHandshake,
  Layers,
  MapPin,
  Mouse,
  MoveVertical,
  Ruler,
  Scissors
} from "lucide-react";
import { PRINT_MATERIALS } from "../../data/printMaterials";
import { FILAMENTS, LAYERS, TIMELINE, clamp01, colourAt, ease, printedAt, range } from "./hero3d/timeline";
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

// Shown on both sides of the finished lantern at the end of the scroll.
const LINK_PANELS = [
  {
    id: "services",
    title: "Services",
    links: [
      { title: "3D model printing", text: "STL and CAD to real parts", to: "/services/3d-model-printing" },
      { title: "Engineering prototyping", text: "Fit, form and functional testing", to: "/services/engineering-prototyping" },
      { title: "Bulk orders (20+)", text: "Batch pricing and fast quotes", to: "/bulk-order" },
      { title: "Materials consulting", text: MATERIAL_NAMES, to: "/materials" },
      { title: "Instant STL quotes", text: "Upload an STL and price it online", to: "/customize" }
    ]
  },
  {
    id: "products",
    title: "Products",
    links: [
      { title: "Home decor and vases", text: "Spiral vases, planters and coasters", to: "/shop?category=home-decor" },
      { title: "Desk and office", text: "Organizers, phone and headphone stands", to: "/shop?category=desk-office-accessories" },
      { title: "Lighting and lamps", text: "3D moon lamps and photo lithophanes", to: "/shop?category=lighting" },
      { title: "Organizers and utility", text: "Cable clips, hooks and keychains", to: "/shop?category=organizers-utility" },
      { title: "Toys, games and hobby", text: "Chess sets, gears and FPV drone guards", to: "/shop?category=toys-games-hobby" }
    ]
  }
];

const isLight = () => document.documentElement.getAttribute("data-theme") !== "dark";

// Runs when the browser has a quiet moment, at the latest after `timeout` ms.
const whenIdle = (run, timeout) =>
  window.requestIdleCallback ? window.requestIdleCallback(run, { timeout }) : setTimeout(run, 200);

const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// Home page hero: a real-time 3D scene (see hero3d/). As the visitor scrolls,
// an open-frame printer prints a lantern layer by layer, the machine comes
// apart around it, the lantern changes colour and lights up, and links to our
// services and products appear beside it.
function Hero() {
  const wrapperRef = useRef(null);
  const stageRef = useRef(null);
  const nightRef = useRef(null);
  const copyRef = useRef(null);
  const cueRef = useRef(null);
  const layersRef = useRef(null);
  const layerCountRef = useRef(null);
  const layerBarRef = useRef(null);
  const coloursRef = useRef(null);
  const linksRef = useRef(null);
  const [reduced] = useState(prefersReducedMotion);

  useEffect(() => {
    const wrapper = wrapperRef.current;
    const stage = stageRef.current;
    if (!wrapper || !stage) return undefined;

    const swatches = Array.from(coloursRef.current.querySelectorAll("i"));
    const panels = Array.from(linksRef.current.children);
    const pointer = { x: 0, y: 0 };
    const look = { x: 0, y: 0 };

    let scene = null;
    let alive = true;
    let visible = true;
    let rafId = 0;
    let last = 0;
    let current = -1;
    let velocity = 0;
    let resting = false;
    let day = isLight() ? 1 : 0;

    // opacity, plus visibility so hidden links cannot be focused or clicked
    const show = (el, o, x = 0, y = 0) => {
      el.style.opacity = String(o);
      el.style.visibility = o > 0.01 ? "visible" : "hidden";
      el.style.translate = `${x}px ${y}px`;
    };

    const note = (el, p, [a, b, c, d]) => {
      const o = ease(range(p, a, b)) * (1 - ease(range(p, c, d)));
      show(el, o, 0, (p < c ? 1 - o : o - 1) * 40);
    };

    const scrollTarget = () => {
      const distance = Math.max(wrapper.offsetHeight - stage.clientHeight, 1);
      return clamp01(-wrapper.getBoundingClientRect().top / distance);
    };

    // The text follows the same scroll value as the 3D scene.
    const layout = (p) => {
      const out = ease(range(p, ...TIMELINE.copyOut));
      show(copyRef.current, 1 - out, out * -60);
      show(cueRef.current, 1 - ease(range(p, 0.005, 0.03)));

      note(layersRef.current, p, TIMELINE.noteLayers);
      const done = printedAt(p);
      layerCountRef.current.textContent = String(Math.round(done * LAYERS));
      layerBarRef.current.style.transform = `scaleX(${done})`;

      nightRef.current.style.opacity = String(ease(range(p, ...TIMELINE.lampOn)));

      note(coloursRef.current, p, TIMELINE.noteColours);
      const active = colourAt(p);
      swatches.forEach((sw) => sw.classList.toggle("on", sw.dataset.colour === active));

      const shown = ease(range(p, ...TIMELINE.links));
      panels.forEach((el, i) => show(el, shown, (i ? 1 : -1) * (1 - shown) * 60));
    };

    const tick = (now) => {
      rafId = requestAnimationFrame(tick);
      const elapsed = (now - last) / 1000;
      last = now;
      if (!scene || !visible) return;
      const dt = Math.min(elapsed, 0.05);
      const target = scrollTarget();
      const before = current;
      if (current < 0) current = target;
      else {
        // Critically damped spring: starts and stops gently, never overshoots.
        const w = 7;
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
      const follow = 1 - Math.exp(-4 * dt);
      const dx = (pointer.x - look.x) * follow;
      const dy = (pointer.y - look.y) * follow;
      look.x += dx;
      look.y += dy;
      // Once the print is finished nothing moves by itself: redraw only when
      // the visitor scrolls or moves the pointer.
      const dayBefore = day;
      day += Math.max(-dt * 2, Math.min(dt * 2, (isLight() ? 1 : 0) - day));
      const still = current === before && day === dayBefore && Math.abs(dx) + Math.abs(dy) < 0.0002;
      if (still && current > TIMELINE.print[1]) {
        if (!resting) scene.rest(current, look, day);
        resting = true;
        return;
      }
      resting = false;
      scene.draw(current, dt, look, day);
      if (current !== before) layout(current);
    };

    const onPointer = (e) => {
      if (e.pointerType !== "mouse") return;
      pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
    };

    const drawNow = () => scene.draw(Math.max(current, 0), 0, look, isLight() ? 1 : 0);

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
    });
    io.observe(wrapper);

    const ro = new ResizeObserver(() => {
      if (!scene) return;
      scene.resize();
      drawNow();
    });
    ro.observe(stage);

    const themes = new MutationObserver(() => {
      if (scene && reduced) drawNow();
    });
    themes.observe(document.documentElement, { attributeFilter: ["data-theme"] });

    if (!reduced) {
      window.addEventListener("pointermove", onPointer, { passive: true });
      layout(scrollTarget());
    }

    // three.js is large, so it loads after the text is on screen.
    import("./hero3d/scene")
      .then(({ createHeroScene }) => (alive ? createHeroScene(stage) : null))
      .then((s) => {
        if (!s) return;
        if (!alive) {
          s.dispose();
          return;
        }
        scene = s;
        if (reduced) drawNow();
        else rafId = requestAnimationFrame(tick);
        stage.classList.add("is-ready");
        whenIdle(() => {
          if (alive) s.prepareLamp().catch(() => {});
        }, 3000);
      })
      .catch((err) => {
        // No WebGL: show the rendered picture without the scroll animation.
        if (!alive) return;
        wrapper.classList.add("is-still", "no-3d");
        show(copyRef.current, 1);
        if (import.meta.env.DEV) console.error("Hero animation could not start:", err);
      });

    return () => {
      alive = false;
      cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onPointer);
      io.disconnect();
      ro.disconnect();
      themes.disconnect();
      scene?.dispose();
      stage.classList.remove("is-ready");
    };
  }, [reduced]);

  return (
    <div className="hero3d">
      <section
        ref={wrapperRef}
        className={`hero3d-scroll${reduced ? " is-still" : ""}`}
        aria-labelledby="hero-title"
      >
        <div className="hero3d-sticky">
          <div ref={nightRef} className="hero3d-night" aria-hidden="true" />
          {/* A picture of the same scene, there at once; the 3D takes over. */}
          <div className="hero3d-poster" aria-hidden="true" />
          <div ref={stageRef} className="hero3d-stage" aria-hidden="true" />

          <div ref={copyRef} className="hero3d-copy hero3d-glass">
            <h1 className="hero3d-title" id="hero-title">
              Precision by Tech. <span>Made by Us.</span>
            </h1>
            <p className="hero3d-lead">
              Custom 3D printing and smart products, directly from our Coimbatore
              workshop to your doorstep.
            </p>
            <div className="hero3d-buttons">
              <Link to="/customize" className="hero3d-btn hero3d-btn-main">
                Upload STL / price print <ArrowRight size={18} aria-hidden="true" />
              </Link>
              <Link to="/about" className="hero3d-btn hero3d-btn-glass">
                About our workshop
              </Link>
            </div>
            <ul className="hero3d-highlights">
              {HIGHLIGHTS.map(({ icon: Icon, label }) => (
                <li key={label}>
                  <Icon size={16} aria-hidden="true" />
                  {label}
                </li>
              ))}
            </ul>
          </div>

          <p ref={cueRef} className="hero3d-cue hero3d-glass" aria-hidden="true">
            <Mouse size={16} /> Scroll to print
          </p>

          <div ref={layersRef} className="hero3d-note hero3d-glass" aria-hidden="true">
            <h2>Great things are built layer by layer</h2>
            <p>As fine as 0.12 mm, printed by our own team in Coimbatore.</p>
            <p className="hero3d-count">
              Layer <strong ref={layerCountRef}>0</strong> of {LAYERS}
            </p>
            <div className="hero3d-bar">
              <i ref={layerBarRef} />
            </div>
          </div>

          <div ref={coloursRef} className="hero3d-note hero3d-glass" aria-hidden="true">
            <h2>In the colour you want</h2>
            <p>Same print, different filament. Choose from {FILAMENTS.length} colours.</p>
            <div className="hero3d-swatches">
              {FILAMENTS.map((c) => (
                <i key={c.id} data-colour={c.id} style={{ background: c.hex }} />
              ))}
            </div>
          </div>

          <div ref={linksRef} className="hero3d-links">
            {LINK_PANELS.map((panel) => (
              <nav key={panel.id} className="hero3d-panel hero3d-glass" aria-label={panel.title}>
                <h2>{panel.title}</h2>
                <ul>
                  {panel.links.map((l) => (
                    <li key={l.to}>
                      <Link to={l.to}>
                        <span>
                          <strong>{l.title}</strong>
                          <small>{l.text}</small>
                        </span>
                        <ChevronRight size={18} aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>
        </div>
      </section>

      <section className="hero3d-features" aria-label="Why print with us">
        <ul>
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <li key={title} className="hero3d-glass">
              <Icon size={26} strokeWidth={1.6} aria-hidden="true" />
              <span>
                <strong>{title}</strong>
                <small>{text}</small>
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export default Hero;
