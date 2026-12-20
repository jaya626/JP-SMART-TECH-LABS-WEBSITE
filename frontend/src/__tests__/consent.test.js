// Cookie consent: nothing optional is allowed before a choice, refusing
// removes stored preferences, and later scripts wait for a yes.
import { beforeEach, describe, expect, it, vi } from "vitest";

const memoryStorage = () => {
  const data = new Map();
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
    clear: () => data.clear(),
  };
};

const target = new EventTarget();
vi.stubGlobal("localStorage", memoryStorage());
vi.stubGlobal("sessionStorage", memoryStorage());
vi.stubGlobal("window", {
  localStorage,
  sessionStorage,
  addEventListener: target.addEventListener.bind(target),
  removeEventListener: target.removeEventListener.bind(target),
  dispatchEvent: target.dispatchEvent.bind(target),
});

const consent = await import("../lib/consent");

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

describe("cookie consent", () => {
  it("allows only essential storage before the visitor chooses", () => {
    expect(consent.hasDecided()).toBe(false);
    expect(consent.hasConsent("essential")).toBe(true);
    expect(consent.hasConsent("preferences")).toBe(false);
    expect(consent.hasConsent("analytics")).toBe(false);
  });

  it("accept all allows every category and is remembered", () => {
    consent.acceptAll();
    expect(consent.hasDecided()).toBe(true);
    expect(consent.hasConsent("preferences")).toBe(true);
    expect(consent.hasConsent("analytics")).toBe(true);
  });

  it("reject optional refuses both and removes stored preferences", () => {
    localStorage.setItem("jp-theme", "dark");
    sessionStorage.setItem("jp-shop-counts", "{}");
    localStorage.setItem("jp_guest_cart", "[]");

    consent.rejectOptional();

    expect(consent.hasDecided()).toBe(true);
    expect(consent.hasConsent("preferences")).toBe(false);
    expect(consent.hasConsent("analytics")).toBe(false);
    expect(localStorage.getItem("jp-theme")).toBeNull();
    expect(sessionStorage.getItem("jp-shop-counts")).toBeNull();
    // Essential storage is kept.
    expect(localStorage.getItem("jp_guest_cart")).toBe("[]");
  });

  it("saves a custom choice", () => {
    consent.saveConsent({ preferences: true, analytics: false });
    expect(consent.hasConsent("preferences")).toBe(true);
    expect(consent.hasConsent("analytics")).toBe(false);
  });

  it("asks again when the consent version changes", () => {
    localStorage.setItem(
      consent.CONSENT_KEY,
      JSON.stringify({ version: consent.CONSENT_VERSION - 1, preferences: true, analytics: true })
    );
    expect(consent.hasDecided()).toBe(false);
    expect(consent.hasConsent("analytics")).toBe(false);
  });

  it("ignores an unreadable saved value", () => {
    localStorage.setItem(consent.CONSENT_KEY, "{not json");
    expect(consent.hasDecided()).toBe(false);
  });

  it("onConsent waits for a yes before running", () => {
    const start = vi.fn();
    consent.onConsent("analytics", start);
    expect(start).not.toHaveBeenCalled();

    consent.rejectOptional();
    expect(start).not.toHaveBeenCalled();

    consent.acceptAll();
    expect(start).toHaveBeenCalledTimes(1);

    // Already allowed: runs straight away.
    const later = vi.fn();
    consent.onConsent("analytics", later);
    expect(later).toHaveBeenCalledTimes(1);
  });
});
