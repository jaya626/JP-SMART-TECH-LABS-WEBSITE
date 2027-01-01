import { lazy } from "react";

/**
 * React.lazy with preload(). A page that was preloaded shows at once, without
 * an empty moment first, which the page turn needs (components/PageTurn.jsx).
 */
export const lazyPage = (load) => {
  let loaded = null;
  const preload = () => load().then((module) => (loaded = module));

  const Page = lazy(() =>
    // React takes the answer straight away when `then` calls back directly.
    loaded ? { then: (done) => done(loaded) } : preload()
  );
  Page.preload = preload;
  return Page;
};

/** Loads every lazyPage inside some route elements. */
export const preloadElements = (elements) => {
  const waiting = [];
  const visit = (node) => {
    if (Array.isArray(node)) node.forEach(visit);
    else if (node?.type) {
      if (node.type.preload) waiting.push(node.type.preload());
      visit(node.props?.children);
    }
  };
  visit(elements);
  return Promise.all(waiting);
};
