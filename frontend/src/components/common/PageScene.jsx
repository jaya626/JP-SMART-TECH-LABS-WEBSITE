import { useEffect, useRef } from "react";

const WAIT_MS = 1500;

// Decoration behind a page title: a 3D printer head prints an object that
// suits the page, layer by layer, and the finished print turns slowly. The
// shop page shows the story of an order instead, from the click to the door.
//   name: "services" | "materials" | "gallery" | "contact" | "shop"
// Stands still when the visitor asked for less motion, and is left out where
// 3D graphics are not available.
export default function PageScene({ name }) {
  const mountRef = useRef(null);

  useEffect(() => {
    const mount = mountRef.current;
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    let alive = true;
    let scene = null;

    // three.js is large, so it loads once the page itself is done.
    const start = () =>
      (name === "shop"
        ? import("./shopStory").then(({ createShopStory }) => createShopStory)
        : import("./pageScene3d").then(({ createPageScene }) => (place, options) => createPageScene(place, name, options)))
        .then((create) => (alive ? create(mount, { still }) : null))
        .then((made) => {
          if (!alive) {
            made?.dispose();
            return;
          }
          scene = made;
          mount.classList.add("is-ready");
        })
        .catch((error) => {
          mount.classList.add("is-off");
          if (import.meta.env.DEV) console.error("Page animation could not start:", error);
        });

    const idle = Boolean(window.requestIdleCallback);
    const handle = idle ? window.requestIdleCallback(start, { timeout: WAIT_MS }) : setTimeout(start, 300);

    return () => {
      alive = false;
      if (idle) window.cancelIdleCallback(handle);
      else clearTimeout(handle);
      scene?.dispose();
      mount.classList.remove("is-ready");
    };
  }, [name]);

  return <div ref={mountRef} className={`page-scene page-scene--${name}`} aria-hidden="true" />;
}
