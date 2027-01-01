import { useEffect, useLayoutEffect, useRef } from "react";

// A new page opens at the top, before it is first drawn. Back and Forward
// return to where the visitor was. Links to an #anchor are left alone.

const MAX_WAIT_MS = 3000;
const positions = new Map();

const jumpTo = (top) => window.scrollTo({ top, left: 0, behavior: "instant" });

// The page may still be loading its products: wait until it is long enough,
// unless the visitor starts scrolling.
const returnTo = (top) => {
  jumpTo(top);
  if (top <= 0 || Math.abs(window.scrollY - top) < 2) return undefined;

  const observer = new ResizeObserver(() => {
    jumpTo(top);
    if (Math.abs(window.scrollY - top) < 2) stop();
  });
  const signs = ["wheel", "touchstart", "keydown", "pointerdown"];
  const stop = () => {
    observer.disconnect();
    window.clearTimeout(timer);
    signs.forEach((name) => window.removeEventListener(name, stop));
  };
  const timer = window.setTimeout(stop, MAX_WAIT_MS);
  signs.forEach((name) => window.addEventListener(name, stop, { passive: true }));
  observer.observe(document.body);
  return stop;
};

export default function ScrollToTop({ location, type }) {
  const { pathname, hash, key } = location;
  const keyRef = useRef(key);
  const pathRef = useRef(pathname);

  // The browser would otherwise move the old page before the new one shows.
  // Reloading the page still returns to the same place.
  useEffect(() => {
    const manual = () => { window.history.scrollRestoration = "manual"; };
    const auto = () => { window.history.scrollRestoration = "auto"; };
    const remember = () => positions.set(keyRef.current, window.scrollY);

    manual();
    window.addEventListener("pagehide", auto);
    window.addEventListener("pageshow", manual);
    window.addEventListener("scroll", remember, { passive: true });
    return () => {
      auto();
      window.removeEventListener("pagehide", auto);
      window.removeEventListener("pageshow", manual);
      window.removeEventListener("scroll", remember);
    };
  }, []);

  useLayoutEffect(() => {
    keyRef.current = key;
    if (pathRef.current === pathname) return undefined;
    pathRef.current = pathname;

    if (type === "POP") return returnTo(positions.get(key) || 0);
    if (!hash) jumpTo(0);
    return undefined;
  }, [pathname, hash, key, type]);

  return null;
}
