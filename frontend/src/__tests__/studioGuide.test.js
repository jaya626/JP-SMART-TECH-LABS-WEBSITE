import { beforeEach, describe, expect, it, vi } from "vitest";

// The guide on the customise page: shown once, and only remembered in the
// browser when the visitor allows preferences.
const KEY = "jp-studio-guide";
let guide;
let consent;

beforeEach(async () => {
  const store = new Map();
  const target = new EventTarget();
  vi.stubGlobal("window", Object.assign(target, {
    localStorage: {
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, value) => store.set(key, value),
      removeItem: (key) => store.delete(key),
    },
    sessionStorage: { removeItem: () => {} },
  }));
  vi.resetModules();
  consent = await import("../lib/consent");
  guide = await import("../lib/studioGuide");
});

describe("customise page guide", () => {
  it("remembers a seen part in the browser once preferences are allowed", async () => {
    consent.acceptAll();
    expect(guide.hasSeenGuide("start")).toBe(false);
    guide.markGuideSeen("start");
    guide.markGuideSeen("files");
    expect(JSON.parse(window.localStorage.getItem(KEY))).toEqual(["start", "files"]);
    vi.resetModules();
    const nextVisit = await import("../lib/studioGuide");
    expect(nextVisit.hasSeenGuide("start")).toBe(true);
    nextVisit.markGuideSeen("start");
    expect(nextVisit.hasSeenGuide("files")).toBe(true);
  });

  it("stores nothing without consent, but does not show twice in one visit", () => {
    consent.rejectOptional();
    guide.markGuideSeen("start");
    expect(guide.hasSeenGuide("start")).toBe(true);
    expect(window.localStorage.getItem(KEY)).toBe(null);
  });

  it("saves it when consent comes later, and forgets it when refused", () => {
    guide.markGuideSeen("start");
    consent.acceptAll();
    expect(JSON.parse(window.localStorage.getItem(KEY))).toEqual(["start"]);
    consent.rejectOptional();
    expect(window.localStorage.getItem(KEY)).toBe(null);
  });
});
