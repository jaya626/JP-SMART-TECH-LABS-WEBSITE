// Cookie sessions on the page side: no tokens in browser storage, the CSRF
// token on every change, old token sessions moved over once, and an
// expired cookie renewed once before the request is retried.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const memoryStorage = () => {
  const data = new Map();
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
    clear: () => data.clear(),
  };
};

vi.stubGlobal("localStorage", memoryStorage());
vi.stubGlobal("sessionStorage", memoryStorage());
vi.stubGlobal("window", {
  addEventListener: () => {},
  removeEventListener: () => {},
  dispatchEvent: () => true,
});

const { default: axios } = await import("axios");
const apiModule = await import("../services/api");
const {
  default: api,
  AUTH_STORAGE_KEY,
  getAuthSession,
  isCompleteSignIn,
  isSignedIn,
  saveAuthSession,
} = apiModule;

const signIn = (overrides = {}) => ({
  user: { id: "user-1", email: "a@example.com" },
  profile: { id: "user-1", role: "customer", is_active: true },
  session: { expires_at: Math.floor(Date.now() / 1000) + 3600 },
  csrfToken: "csrf-1",
  ...overrides,
});

// Records what each request would send instead of sending it.
let sent;
let answer;
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  sent = [];
  answer = () => ({ status: 200, data: { success: true } });
  api.defaults.adapter = async (config) => {
    sent.push(config);
    const { status, data } = answer(config, sent.length);
    const response = { status, data, headers: {}, config, statusText: "" };
    if (status >= 400) {
      const error = new Error(`status ${status}`);
      error.config = config;
      error.response = response;
      throw error;
    }
    return response;
  };
});

afterEach(() => vi.restoreAllMocks());

describe("stored session", () => {
  it("keeps who is signed in and the CSRF token, never a token", () => {
    saveAuthSession({ ...signIn(), session: { expires_at: 1, access_token: "A", refresh_token: "R" } });
    const raw = sessionStorage.getItem(AUTH_STORAGE_KEY);
    expect(raw).not.toContain("\"A\"");
    expect(raw).not.toContain("\"R\"");
    expect(JSON.parse(raw)).toMatchObject({ csrfToken: "csrf-1", user: { id: "user-1" } });
  });

  it("'remember me' keeps it in localStorage, otherwise sessionStorage", () => {
    saveAuthSession(signIn(), { remember: true });
    expect(localStorage.getItem(AUTH_STORAGE_KEY)).toBeTruthy();
    expect(sessionStorage.getItem(AUTH_STORAGE_KEY)).toBeNull();
  });

  it("recognises a complete sign-in answer", () => {
    expect(isCompleteSignIn(signIn())).toBe(true);
    expect(isCompleteSignIn({ ...signIn(), csrfToken: undefined })).toBe(false);
    expect(isSignedIn(getAuthSession())).toBe(false);
  });
});

describe("requests", () => {
  it("send cookies and add the CSRF token to changes only", async () => {
    saveAuthSession(signIn());
    await api.get("/cart");
    await api.post("/cart/items", {});

    expect(sent[0].withCredentials).toBe(true);
    expect(sent[0].headers["X-CSRF-Token"]).toBeUndefined();
    expect(sent[0].headers.Authorization).toBeUndefined();
    expect(sent[1].headers["X-CSRF-Token"]).toBe("csrf-1");
  });

  it("an expired cookie is renewed once and the request retried with the new CSRF token", async () => {
    saveAuthSession(signIn());
    const refresh = vi.spyOn(axios, "post").mockResolvedValue({
      data: { data: signIn({ csrfToken: "csrf-2" }) },
    });
    answer = (config, count) => (count === 1 ? { status: 401, data: {} } : { status: 200, data: { ok: true } });

    const response = await api.post("/cart/items", {});

    expect(response.data.ok).toBe(true);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(refresh.mock.calls[0][0]).toMatch(/\/auth\/refresh$/);
    expect(refresh.mock.calls[0][2]).toMatchObject({ withCredentials: true });
    expect(sent[1].headers["X-CSRF-Token"]).toBe("csrf-2");
  });

  it("a refused refresh signs the page out", async () => {
    saveAuthSession(signIn());
    vi.spyOn(axios, "post").mockRejectedValue({ response: { status: 401 } });
    answer = () => ({ status: 401, data: {} });

    await expect(api.get("/cart")).rejects.toMatchObject({ status: 401 });
    expect(getAuthSession()).toBeNull();
  });

  it("an old token session is moved to cookies before the first request", async () => {
    sessionStorage.setItem(
      AUTH_STORAGE_KEY,
      JSON.stringify({ access_token: "old-A", refresh_token: "old-R", ...signIn() })
    );
    const refresh = vi.spyOn(axios, "post").mockResolvedValue({ data: { data: signIn({ csrfToken: "csrf-3" }) } });

    await api.get("/cart");

    expect(refresh.mock.calls[0][1]).toMatchObject({ refreshToken: "old-R" });
    const stored = sessionStorage.getItem(AUTH_STORAGE_KEY);
    expect(stored).not.toContain("old-R");
    expect(stored).not.toContain("old-A");
    expect(sent[0].headers.Authorization).toBeUndefined();
  });
});
