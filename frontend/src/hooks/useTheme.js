import { useSyncExternalStore } from "react";

import { CONSENT_EVENT, hasConsent } from "../lib/consent";

// Light / dark theme, stored in localStorage ("jp-theme") and applied as
// <html data-theme="...">. public/theme-init.js sets it before the first
// paint; this hook keeps React components in step with it.
// The device setting is the default. Picking the other theme overrides it;
// switching back to the device's own theme makes the site follow it again.
// The choice is saved only with consent for "preferences"; otherwise it
// lasts for this visit, and is saved if the visitor agrees later.
const STORAGE_KEY = "jp-theme";
const listeners = new Set();
let chosenThisVisit = null;

const saveTheme = (theme) => {
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Private mode: the choice lasts for this visit only.
  }
};

const forgetTheme = () => {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage unavailable: nothing was saved.
  }
};

const deviceTheme = () =>
  window.matchMedia?.("(prefers-color-scheme: dark)")?.matches ? "dark" : "light";

if (typeof window !== "undefined") {
  window.addEventListener(CONSENT_EVENT, (event) => {
    if (event.detail?.preferences && chosenThisVisit) saveTheme(chosenThisVisit);
  });
}

const readTheme = () =>
  document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";

export function setTheme(theme) {
  const next = theme === "dark" ? "dark" : "light";
  const root = document.documentElement;

  // Animate colours only while switching, never on page load.
  root.classList.add("theme-transition");
  root.setAttribute("data-theme", next);
  window.setTimeout(() => root.classList.remove("theme-transition"), 350);

  if (next === deviceTheme()) {
    chosenThisVisit = null;
    forgetTheme();
  } else {
    chosenThisVisit = next;
    if (hasConsent("preferences")) saveTheme(next);
  }

  listeners.forEach((listener) => listener());
}

const subscribe = (listener) => {
  listeners.add(listener);

  // Follow the device setting until the visitor picks a theme.
  const media = window.matchMedia?.("(prefers-color-scheme: dark)");
  const onSystemChange = (event) => {
    let saved = null;
    try {
      saved = localStorage.getItem(STORAGE_KEY);
    } catch {
      saved = null;
    }
    if (!saved && !chosenThisVisit) {
      document.documentElement.setAttribute("data-theme", event.matches ? "dark" : "light");
      listener();
    }
  };
  media?.addEventListener?.("change", onSystemChange);

  return () => {
    listeners.delete(listener);
    media?.removeEventListener?.("change", onSystemChange);
  };
};

export default function useTheme() {
  const theme = useSyncExternalStore(subscribe, readTheme, () => "light");
  return {
    theme,
    isDark: theme === "dark",
    toggleTheme: () => setTheme(theme === "dark" ? "light" : "dark"),
  };
}
