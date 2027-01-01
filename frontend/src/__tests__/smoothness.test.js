import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";

const store = new Map();
const storage = {
  getItem: (key) => store.get(key) ?? null,
  setItem: (key, value) => store.set(key, String(value)),
  removeItem: (key) => store.delete(key),
};

let consent;
let catalog;

beforeEach(async () => {
  store.clear();
  vi.stubGlobal("localStorage", storage);
  vi.stubGlobal("sessionStorage", { ...storage, getItem: () => null, removeItem: () => {} });
  vi.stubGlobal("window", {
    localStorage: storage, sessionStorage: storage, addEventListener() {}, dispatchEvent() {},
    location: { hostname: "localhost" },
  });
  consent = await import("../lib/consent");
  catalog = await import("../lib/savedCatalog");
});
afterEach(() => vi.unstubAllGlobals());

const clientWith = (entries) => {
  const client = new QueryClient();
  entries.forEach(([key, data]) => client.setQueryData(key, data));
  return client;
};
const shop = [["catalog", "categories"], [{ id: "c1" }]];

describe("the shop as last seen", () => {
  test("is saved and shown again only with consent", () => {
    catalog.saveCatalog(clientWith([shop]));
    expect(store.has(consent.SAVED_CATALOG_KEY)).toBe(false);

    consent.saveConsent({ preferences: true });
    catalog.saveCatalog(clientWith([shop, [["orders"], ["private"]]]));
    expect(store.get(consent.SAVED_CATALOG_KEY)).not.toContain("private");

    const next = new QueryClient();
    catalog.restoreCatalog(next);
    expect(next.getQueryData(shop[0])).toEqual(shop[1]);

    consent.saveConsent({ preferences: false });
    expect(store.has(consent.SAVED_CATALOG_KEY)).toBe(false);
  });

  test("is not kept for sellers", () => {
    consent.saveConsent({ preferences: true });
    store.set("jp_auth_session", JSON.stringify({ user: { id: "s" }, profile: { role: "seller" } }));
    catalog.saveCatalog(clientWith([shop]));
    expect(store.has(consent.SAVED_CATALOG_KEY)).toBe(false);
  });

  test("is dropped after three days", () => {
    consent.saveConsent({ preferences: true });
    catalog.saveCatalog(clientWith([shop]), Date.now() - 4 * 24 * 3600 * 1000);
    const next = new QueryClient();
    catalog.restoreCatalog(next);
    expect(next.getQueryData(shop[0])).toBeUndefined();
    expect(store.has(consent.SAVED_CATALOG_KEY)).toBe(false);
  });
});

describe("photo sizes", () => {
  const photo = "https://abc.supabase.co/storage/v1/object/public/product-images/a b.png";

  test("only uploaded photos on the live site are resized", async () => {
    const { isResizable, resizedUrl } = await import("../components/common/SmartImage");
    expect(isResizable(photo, "www.jpsmarttechlabs.com")).toBe(true);
    expect(isResizable(photo, "localhost")).toBe(false);
    expect(isResizable("/brand/logo.png", "www.jpsmarttechlabs.com")).toBe(false);
    expect(isResizable("https://evil.example/storage/v1/object/public/a.png", "www.jpsmarttechlabs.com")).toBe(false);
    expect(isResizable(null, "www.jpsmarttechlabs.com")).toBe(false);
    expect(resizedUrl(photo, 640)).toBe(`/_vercel/image?url=${encodeURIComponent(photo)}&w=640&q=75`);
  });
});

test("a preloaded page is ready without waiting", async () => {
  const { lazyPage, preloadElements } = await import("../lib/lazyPage");
  const Page = lazyPage(async () => ({ default: () => "page" }));
  await preloadElements({ type: "div", props: { children: [{ type: Page, props: {} }] } });
  // React reads a lazy component through _init; it throws while still loading.
  expect(Page._init(Page._payload)()).toBe("page");
});
