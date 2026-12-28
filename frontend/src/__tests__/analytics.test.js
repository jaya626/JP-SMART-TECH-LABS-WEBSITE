// Google Tag Manager waits for consent, runs only on the live site and
// stays off pages that can hold a sign-in token.
import { beforeEach, describe, expect, it, vi } from "vitest";

const DISABLED = "ga-disable-G-00N9TVET47";
let scripts;
let cookieWrites;
let allowed;

vi.mock("../lib/consent", () => ({ hasConsent: () => allowed }));

const start = async (hostname = "www.jpsmarttechlabs.com") => {
  vi.resetModules();
  scripts = [];
  cookieWrites = [];
  vi.stubGlobal("window", { location: { hostname } });
  vi.stubGlobal("document", {
    createElement: () => ({}),
    head: { appendChild: (script) => scripts.push(script.src) },
    get cookie() { return "_ga=1; _ga_00N9TVET47=2; other=3"; },
    set cookie(value) { cookieWrites.push(value); },
  });
  return (await import("../lib/analytics")).updateAnalytics;
};

beforeEach(() => { allowed = true; });

describe("analytics", () => {
  it("does not load without consent", async () => {
    allowed = false;
    (await start())("/shop");
    expect(scripts).toEqual([]);
  });

  it("loads once after consent, with advertising refused", async () => {
    const update = await start();
    update("/");
    update("/shop");
    expect(scripts).toEqual(["https://www.googletagmanager.com/gtm.js?id=GTM-WK8B8C93"]);
    const [command, action, settings] = window.dataLayer[0];
    expect([command, action]).toEqual(["consent", "default"]);
    expect(settings).toMatchObject({ analytics_storage: "granted", ad_storage: "denied", ad_user_data: "denied" });
  });

  it.each(["/reset-password", "/verify-email", "/auth/callback", "/seller/orders"])("stays off on %s", async (path) => {
    (await start())(path);
    expect(scripts).toEqual([]);
    expect(window[DISABLED]).toBe(true);
  });

  it("stops and removes its cookies when consent is withdrawn", async () => {
    const update = await start();
    update("/");
    expect(window[DISABLED]).toBe(false);
    allowed = false;
    update("/");
    expect(window[DISABLED]).toBe(true);
    expect(cookieWrites.some((value) => value.startsWith("_ga_00N9TVET47=;"))).toBe(true);
    expect(cookieWrites.some((value) => value.startsWith("other="))).toBe(false);
  });

  it("does not run outside the live site", async () => {
    (await start("localhost"))("/");
    expect(scripts).toEqual([]);
  });
});
