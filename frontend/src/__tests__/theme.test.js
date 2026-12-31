// Theme: the device setting is the default, a different choice overrides it,
// and going back to the device's theme makes the site follow the device again.
import { beforeEach, describe, expect, it, vi } from "vitest";

const data = new Map();
const target = new EventTarget();
let deviceDark = false;
let applied = null;

vi.stubGlobal("localStorage", {
  getItem: (key) => (data.has(key) ? data.get(key) : null),
  setItem: (key, value) => data.set(key, String(value)),
  removeItem: (key) => data.delete(key),
});
vi.stubGlobal("window", {
  localStorage,
  sessionStorage: localStorage,
  setTimeout: () => 0,
  matchMedia: () => ({ matches: deviceDark }),
  addEventListener: target.addEventListener.bind(target),
  removeEventListener: target.removeEventListener.bind(target),
  dispatchEvent: target.dispatchEvent.bind(target),
});
vi.stubGlobal("document", {
  documentElement: {
    classList: { add() {}, remove() {} },
    getAttribute: () => applied,
    setAttribute: (name, value) => { applied = value; },
  },
});

const { setTheme } = await import("../hooks/useTheme");
const { acceptAll } = await import("../lib/consent");

beforeEach(() => {
  data.clear();
  deviceDark = false;
  setTheme("light");
});

describe("theme choice", () => {
  it("saves a theme that differs from the device", () => {
    acceptAll();
    setTheme("dark");
    expect(applied).toBe("dark");
    expect(localStorage.getItem("jp-theme")).toBe("dark");
  });

  it("follows the device again after switching back to its theme", () => {
    deviceDark = true;
    acceptAll();
    setTheme("light");
    expect(localStorage.getItem("jp-theme")).toBe("light");
    setTheme("dark");
    expect(applied).toBe("dark");
    expect(localStorage.getItem("jp-theme")).toBeNull();
  });

  it("stores nothing without consent, and saves the choice if consent comes later", () => {
    setTheme("dark");
    expect(localStorage.getItem("jp-theme")).toBeNull();
    acceptAll();
    expect(localStorage.getItem("jp-theme")).toBe("dark");
  });
});
