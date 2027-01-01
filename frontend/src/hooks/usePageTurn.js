import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { matchRoutes, useLocation, useNavigationType } from "react-router-dom";

import { preloadElements } from "../lib/lazyPage";

// ==========================================
// 3D PAGE TURN
// The old page stays until the next one has loaded, then both turn in space
// (styles/motion.css). The browser turns two sharp pictures of the pages on
// the graphics card, so it stays smooth however long the page is. Browsers
// without view transitions, and visitors who ask for less motion, simply get
// the next page.
// ==========================================

const SLOW_MS = 300;

const wantsMotion = () =>
  Boolean(document.startViewTransition) &&
  !document.hidden &&
  !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// The router numbers the history entries: a lower number means "back".
const historyIndex = () => window.history.state?.idx ?? 0;

// The product photo flies between its card and the product page: both get
// the same name, one before and one after the change.
const PHOTO_NAME = "product-photo";

const onScreen = (img) => {
  const box = img.getBoundingClientRect();
  return box.width > 0 && box.bottom > 80 && box.top < window.innerHeight;
};

// The photo of a product: on its own page, or on its card in a list.
const photoOf = (productPath, pagePath) => {
  const photos = productPath === pagePath
    ? [...document.querySelectorAll(".details-main-image img")]
    : [...document.querySelectorAll("a[href^='/product/'] img")]
        .filter((img) => img.closest("a").pathname === productPath);
  return photos.find(onScreen);
};

const isProduct = (path) => path.startsWith("/product/");

/** Returns the location and navigation type to draw, and whether the next page is slow. */
export default function usePageTurn(routes) {
  const location = useLocation();
  const type = useNavigationType();
  const [shown, setShown] = useState(() => ({ location, type, index: historyIndex() }));
  const [slow, setSlow] = useState(false);

  const samePage = shown.location.pathname === location.pathname;

  useEffect(() => {
    const next = { location, type, index: historyIndex() };

    if (samePage) {
      if (shown.location !== location) setShown(next);
      return undefined;
    }

    let current = true;
    const slowTimer = window.setTimeout(() => setSlow(true), SLOW_MS);

    const turn = () => {
      window.clearTimeout(slowTimer);
      if (!current) return;
      setSlow(false);

      if (!wantsMotion()) {
        setShown(next);
        return;
      }

      const root = document.documentElement;
      root.dataset.turn = next.index < shown.index ? "back" : "forward";

      const from = shown.location.pathname;
      const to = location.pathname;
      const product = isProduct(to) ? to : isProduct(from) ? from : null;
      const before = product && photoOf(product, from);
      let after = null;
      if (before) before.style.viewTransitionName = PHOTO_NAME;

      const transition = document.startViewTransition(() => {
        flushSync(() => setShown(next));
        if (!before) return;
        before.style.viewTransitionName = "";
        after = photoOf(product, to);
        if (after) after.style.viewTransitionName = PHOTO_NAME;
      });
      // Interrupted by the next click: nothing to do, the page is there.
      transition.ready.catch(() => {});
      transition.finished.catch(() => {}).finally(() => {
        if (after) after.style.viewTransitionName = "";
      });
    };

    const matches = matchRoutes(routes, location) || [];
    // If a file fails to load, the page itself reports it as before.
    preloadElements(matches.map((match) => match.route.element)).catch(() => {}).then(turn);

    return () => {
      current = false;
      window.clearTimeout(slowTimer);
    };
  }, [location, type, samePage, shown, routes]);

  return {
    location: samePage ? location : shown.location,
    type: samePage ? type : shown.type,
    slow: slow && !samePage,
  };
}
