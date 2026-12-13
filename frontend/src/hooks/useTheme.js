import { useSyncExternalStore } from "react";

// Light / dark theme, stored in localStorage ("jp-theme") and applied as
// <html data-theme="...">. public/theme-init.js sets it before the first
// paint; this hook keeps React components in step with it.
const STORAGE_KEY = "jp-theme";
const listeners = new Set();

const readTheme = () =>
  document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";

export function setTheme(theme) {
  const next = theme === "dark" ? "dark" : "light";
  const root = document.documentElement;

  // Animate colours only while switching, never on page load.
  root.classList.add("theme-transition");
  root.setAttribute("data-theme", next);
  window.setTimeout(() => root.classList.remove("theme-transition"), 350);

  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Private mode: the choice lasts for this visit only.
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
    if (!saved) {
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
