import { useEffect } from "react";

// Cards lean towards the mouse in 3D. One listener serves every card on the
// site, and only the card under the pointer is touched. Not on touch screens.
const CARDS = ".product-card, .category-card, .svc-card, .mat-card, .gallery-tile";
const MAX_DEGREES = 7;

export default function useCardTilt() {
  useEffect(() => {
    const allowed = window.matchMedia(
      "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)"
    );
    let card = null;
    let frame = 0;
    let point = null;

    const release = () => {
      if (card) card.style.transform = "";
      card = null;
    };

    const lean = () => {
      frame = 0;
      const next = point.target.closest?.(CARDS) || null;
      if (next !== card) release();
      if (!next) return;
      card = next;
      const box = card.getBoundingClientRect();
      const x = Math.min(1, Math.max(0, (point.clientX - box.left) / box.width)) - 0.5;
      const y = Math.min(1, Math.max(0, (point.clientY - box.top) / box.height)) - 0.5;
      card.style.transform =
        `perspective(900px) rotateX(${(-y * MAX_DEGREES).toFixed(2)}deg) rotateY(${(x * MAX_DEGREES).toFixed(2)}deg) translateZ(12px)`;
    };

    const onMove = (event) => {
      if (event.pointerType !== "mouse" || !allowed.matches) return;
      point = event;
      if (!frame) frame = requestAnimationFrame(lean);
    };

    document.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", release);
    return () => {
      cancelAnimationFrame(frame);
      release();
      document.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", release);
    };
  }, []);
}
