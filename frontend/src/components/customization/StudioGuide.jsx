import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ArrowRight, X } from "lucide-react";

const GAP = 14;
const EDGE = 12;

// Beside the lit part where there is room: right, left, below, above, or over it.
const placeCard = (spot, width, height) => {
  const [screenW, screenH] = [window.innerWidth, window.innerHeight];
  const keep = (value, size, limit) => Math.max(EDGE, Math.min(value, limit - size - EDGE));
  const middle = keep(spot.top + spot.height / 2 - height / 2, height, screenH);
  if (screenW - spot.right > width + GAP + EDGE) return { left: spot.right + GAP, top: middle };
  if (spot.left > width + GAP + EDGE) return { left: spot.left - width - GAP, top: middle };
  const centre = keep(spot.left + spot.width / 2 - width / 2, width, screenW);
  if (screenH - spot.bottom > height + GAP + EDGE) return { left: centre, top: spot.bottom + GAP };
  if (spot.top > height + GAP + EDGE) return { left: centre, top: spot.top - height - GAP };
  return { left: centre, top: screenH - height - EDGE };
};

/**
 * Walks a visitor through the page: lights up one part at a time and explains
 * it. steps: [{ target: value of data-guide, title, text }]; onClose(): done or skipped.
 */
export default function StudioGuide({ steps, onClose }) {
  const [index, setIndex] = useState(0);
  const lightRef = useRef(null);
  const cardRef = useRef(null);
  const nextRef = useRef(null);
  const step = steps[index];
  const last = index === steps.length - 1;

  useLayoutEffect(() => {
    const target = document.querySelector(`[data-guide="${step.target}"]`);
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const box = target?.getBoundingClientRect();
    if (box && (box.top < 70 || box.bottom > window.innerHeight)) {
      target.scrollIntoView({ block: box.height > window.innerHeight * 0.7 ? "start" : "center", behavior: still ? "auto" : "smooth" });
    }
    // Follows the part while the page scrolls or changes size.
    let frame = 0;
    const follow = () => {
      frame = requestAnimationFrame(follow);
      const spot = target?.getBoundingClientRect() || new DOMRect(window.innerWidth / 2, window.innerHeight / 2, 0, 0);
      const light = lightRef.current;
      const card = cardRef.current;
      if (!light || !card) return;
      Object.assign(light.style, { left: `${spot.left - 5}px`, top: `${spot.top - 5}px`, width: `${spot.width + 10}px`, height: `${spot.height + 10}px` });
      const { left, top } = placeCard(spot, card.offsetWidth, card.offsetHeight);
      Object.assign(card.style, { left: `${left}px`, top: `${top}px` });
    };
    follow();
    nextRef.current?.focus({ preventScroll: true });
    return () => cancelAnimationFrame(frame);
  }, [step]);

  useEffect(() => {
    const opener = document.activeElement;
    return () => opener?.focus?.({ preventScroll: true });
  }, []);

  const onKeyDown = (event) => {
    if (event.key === "Escape") onClose();
    if (event.key !== "Tab") return;
    // The keyboard stays in the guide while it is open.
    const buttons = [...cardRef.current.querySelectorAll("button")];
    const at = buttons.indexOf(document.activeElement);
    event.preventDefault();
    buttons[(at + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length].focus();
  };

  return createPortal(
    <div className="studio-guide" onKeyDown={onKeyDown}>
      <div ref={lightRef} className="studio-guide-light" />
      <div ref={cardRef} className="studio-guide-card" role="dialog" aria-modal="true" aria-labelledby="studio-guide-title" aria-describedby="studio-guide-text">
        <div className="studio-guide-top">
          <span>{steps.length > 1 ? `Step ${index + 1} of ${steps.length}` : "Good to know"}</span>
          <button type="button" onClick={onClose} aria-label="Close the guide"><X size={16} /></button>
        </div>
        <h3 id="studio-guide-title">{step.title}</h3>
        <p id="studio-guide-text">{step.text}</p>
        <div className="studio-guide-foot">
          <span className="studio-guide-dots" aria-hidden="true">
            {steps.length > 1 && steps.map((item, i) => <i key={item.target + item.title} className={i === index ? "on" : ""} />)}
          </span>
          {index > 0 && (
            <button type="button" className="studio-ghost" onClick={() => setIndex(index - 1)}><ArrowLeft size={14} /> Back</button>
          )}
          <button ref={nextRef} type="button" className="studio-primary" onClick={() => (last ? onClose() : setIndex(index + 1))}>
            {last ? "Got it" : <>Next <ArrowRight size={14} /></>}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
