
import axios from "axios";

import { invalidateCatalog, resetQueryCache } from "../lib/queryClient";

// ==========================================
// API CONFIGURATION
// ==========================================

// Sign-in cookies are SameSite=Lax, so browsers only accept them when the
// API is on the same site as the page. On the real domain the api
// subdomain is always used, even if the build was given another address
// (such as the onrender.com one, where every login is lost).
const LIVE_SITE = "jpsmarttechlabs.com";

export const resolveApiBaseUrl = (hostname, configured) => {
  const url = (configured || "http://localhost:5000/api/v1").replace(/\/$/, "");
  const onLiveSite = hostname === LIVE_SITE || hostname === `www.${LIVE_SITE}`;
  return onLiveSite ? `https://api.${LIVE_SITE}/api/v1` : url;
};

export const API_BASE_URL = resolveApiBaseUrl(
  globalThis.window?.location?.hostname,
  import.meta.env.VITE_API_BASE_URL
);

export const AUTH_STORAGE_KEY = "jp_auth_session";

// Refresh this many seconds before the access token actually expires.
const EXPIRY_SKEW_SECONDS = 30;

// Auth endpoints that must never trigger a token refresh or carry
// the stored session token.
const PUBLIC_AUTH_PATHS = [
  "/auth/login",
  "/auth/register",
  "/auth/refresh",
  "/auth/forgot-password",
  "/auth/reset-password",
  "/auth/verify-email",
  "/auth/resend-verification",
  "/auth/google",
];

const isPublicAuthRequest = (config) =>
  PUBLIC_AUTH_PATHS.some((path) => config?.url?.startsWith(path));

// ==========================================
// AXIOS INSTANCE
// ==========================================

// The session lives in HttpOnly cookies set by the API, so every request
// sends credentials. Page scripts never see the access or refresh token.
const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

const CSRF_HEADER = "X-CSRF-Token";
const UNSAFE_METHODS = new Set(["post", "put", "patch", "delete"]);

// ==========================================
// AUTHENTICATION SESSION STORAGE
// ==========================================

export const getAuthSession = () => {
  try {
    const storedSession =
      localStorage.getItem(AUTH_STORAGE_KEY) ||
      sessionStorage.getItem(AUTH_STORAGE_KEY);

    if (!storedSession) {
      return null;
    }

    return JSON.parse(storedSession);
  } catch (error) {
    console.error("Unable to read authentication session:", error);
    return null;
  }
};

// Fired on this tab whenever the stored session is saved or cleared.
// (Other tabs see the browser's own "storage" event.)
export const AUTH_CHANGE_EVENT = "jp-auth-change";

const notifyAuthChange = () => {
  // Signing in, out or switching account: drop cached catalogue answers,
  // which can differ for sellers (inactive products).
  resetQueryCache();
  window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
};

// Signed in or out in another tab: this tab's cached answers go too.
if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key === null || event.key === AUTH_STORAGE_KEY) resetQueryCache();
  });
}

// Successful writes that can change what the shop shows (seller edits,
// orders moving stock, reviews, cancellations) mark the cached catalogue
// out of date. Mirrors the API's own cache clearing.
const CATALOG_WRITES = [/^\/seller\//, /^\/products\//, /^\/checkout\//, /^\/account\/orders\//, /^\/payments\//];

const isCatalogWrite = (config) =>
  !["get", "head", "options"].includes((config?.method || "get").toLowerCase()) &&
  CATALOG_WRITES.some((pattern) => pattern.test(config?.url || ""));

// Raw stored value: a cheap, comparable snapshot for subscribers.
export const getStoredAuthSnapshot = () =>
  localStorage.getItem(AUTH_STORAGE_KEY) ||
  sessionStorage.getItem(AUTH_STORAGE_KEY) ||
  "";

export const clearAuthSession = ({ silent = false } = {}) => {
  const hadSession = Boolean(getStoredAuthSnapshot());

  localStorage.removeItem(AUTH_STORAGE_KEY);
  sessionStorage.removeItem(AUTH_STORAGE_KEY);

  if (hadSession && !silent) notifyAuthChange();
};

// What the page keeps about the signed-in account: who it is, when the
// session needs renewing, and the CSRF token to echo on changes. No
// tokens: those stay in the API's HttpOnly cookies.
// remember = true keeps it after the browser closes (the cookies follow
// the same choice on the server).
export const saveAuthSession = (
  { session, user, profile, csrfToken },
  { remember = false } = {}
) => {
  const previous = getAuthSession();
  const authSession = {
    expires_at: session?.expires_at || null,
    csrfToken: csrfToken || previous?.csrfToken || null,
    user,
    profile,
  };

  clearAuthSession({ silent: true });

  (remember ? localStorage : sessionStorage).setItem(
    AUTH_STORAGE_KEY,
    JSON.stringify(authSession)
  );

  notifyAuthChange();

  return authSession;
};

// Signed in, as far as this page knows (the cookies decide on the server).
export const isSignedIn = (session) =>
  Boolean(session?.user?.id && session?.profile?.role);

// A stored session with the fields every protected page relies on.
export const isUsableSession = (session) =>
  Boolean(isSignedIn(session) && session.profile.is_active === true);

// A session saved before tokens moved into cookies: it still holds the
// refresh token, which is exchanged once for cookies, then forgotten.
const isLegacySession = (session) => Boolean(session?.refresh_token);

// Sign-in answers (login, Google, verify email) must carry these.
export const isCompleteSignIn = (result) =>
  Boolean(result?.user?.id && result?.profile && result?.csrfToken && result?.session?.expires_at);

export const isSessionExpired = (session, skewSeconds = 0) =>
  Boolean(
    session?.expires_at &&
    session.expires_at - skewSeconds <= Math.floor(Date.now() / 1000)
  );

// Where a signed-in account belongs by default.
// Admins use the seller portal: everything a seller can do, they can too.
export const usesSellerPortal = (role) => role === "seller" || role === "admin";

export const getHomePathForRole = (role) => {
  if (usesSellerPortal(role)) return "/seller/dashboard";
  if (role === "customer") return "/customer-account";
  return "/";
};

// First field error from a validation response, else the general message.
// (The backend uses "errors" or "details" for field errors.)
export const getApiErrorMessage = (
  error,
  fallback = "Something went wrong. Please try again."
) =>
  error?.data?.errors?.[0]?.message ||
  error?.data?.details?.[0]?.message ||
  error?.message ||
  fallback;

// ==========================================
// SESSION REFRESH
// One refresh at a time; concurrent callers share the same promise.
// Resolves to the new session, or null when the user must log in again.
// ==========================================

let refreshPromise = null;

export const refreshAuthSession = () => {
  if (refreshPromise) return refreshPromise;

  const current = getAuthSession();

  if (!isSignedIn(current) && !isLegacySession(current)) {
    return Promise.resolve(null);
  }

  const remember = Boolean(localStorage.getItem(AUTH_STORAGE_KEY));

  // The refresh cookie does the work; the old stored token is sent only
  // to move a pre-cookie session over.
  refreshPromise = axios
    .post(
      `${API_BASE_URL}/auth/refresh`,
      {
        remember,
        ...(isLegacySession(current) ? { refreshToken: current.refresh_token } : {}),
      },
      // The server can take a while to wake up; giving up early would look
      // like being signed out.
      { timeout: 60000, withCredentials: true }
    )
    .then((response) => {
      const result = response.data?.data || {};

      if (!isCompleteSignIn(result)) {
        clearAuthSession();
        return null;
      }

      return saveAuthSession(result, { remember });
    })
    .catch((error) => {
      // Rejected refresh: the session is over. Network problems keep the
      // stored session so a later retry can still succeed.
      if (error.response && [400, 401, 403].includes(error.response.status)) {
        clearAuthSession();
      }

      return null;
    })
    .finally(() => {
      refreshPromise = null;
    });

  return refreshPromise;
};

// ==========================================
// REQUEST INTERCEPTOR
// AUTOMATIC BEARER TOKEN ATTACHMENT
// ==========================================

api.interceptors.request.use(
  async (config) => {
    // Requests that set their own token (password reset link) or public
    // auth endpoints are sent as-is (still with cookies).
    if (config.headers?.Authorization || isPublicAuthRequest(config)) {
      return config;
    }

    let session = getAuthSession();

    // Renew an expiring session (or move an old one to cookies) first.
    if (
      isLegacySession(session) ||
      (isSignedIn(session) && isSessionExpired(session, EXPIRY_SKEW_SECONDS))
    ) {
      session = (await refreshAuthSession()) || getAuthSession();
    }

    // Changes carry the CSRF token; the API compares it with its cookie.
    if (session?.csrfToken && UNSAFE_METHODS.has((config.method || "get").toLowerCase())) {
      config.headers[CSRF_HEADER] = session.csrfToken;
    }

    return config;
  },
  (error) => Promise.reject(error)
);

// ==========================================
// RESPONSE INTERCEPTOR
// CENTRALIZED ERROR HANDLING
// ==========================================

// Read-only requests are retried when the server is waking up or briefly
// unreachable (timeout, network error, 502/503/504). Writes are never
// retried, so an order or message can't be sent twice.
const RETRYABLE_STATUS = new Set([502, 503, 504]);
const MAX_GET_RETRIES = 2;
const RETRY_TIMEOUT_MS = 45000;

export const shouldRetryRead = (error) => {
  const config = error.config;
  if (!config || (config.method || "get").toLowerCase() !== "get") return false;
  if ((config._readRetries || 0) >= MAX_GET_RETRIES) return false;
  if (axios.isCancel?.(error) || error.code === "ERR_CANCELED") return false;
  return !error.response || RETRYABLE_STATUS.has(error.response.status);
};

api.interceptors.response.use(
  (response) => {
    if (isCatalogWrite(response.config)) invalidateCatalog();
    return response;
  },
  async (error) => {
    const config = error.config;

    if (shouldRetryRead(error)) {
      config._readRetries = (config._readRetries || 0) + 1;
      config.timeout = Math.max(config.timeout || 0, RETRY_TIMEOUT_MS);
      await new Promise((resolve) => setTimeout(resolve, 1500 * config._readRetries));
      return api(config);
    }

    // Session cookie expired (401) or CSRF token out of date (403 from
    // another tab's sign-in): renew once and retry the request.
    const needsRenewal =
      error.response?.status === 401 ||
      (error.response?.status === 403 && error.response.data?.code === "CSRF_FAILED");

    if (
      needsRenewal &&
      config &&
      !config._retriedAfterRefresh &&
      !isPublicAuthRequest(config) &&
      isSignedIn(getAuthSession())
    ) {
      config._retriedAfterRefresh = true;

      const refreshed = await refreshAuthSession();

      if (refreshed) {
        if (refreshed.csrfToken && UNSAFE_METHODS.has((config.method || "get").toLowerCase())) {
          config.headers[CSRF_HEADER] = refreshed.csrfToken;
        }
        return api(config);
      }
    }

    if (error.response) {
      const serverMessage =
        error.response.data?.message ||
        "Something went wrong. Please try again.";

      return Promise.reject({
        ...error,
        message: serverMessage,
        status: error.response.status,
        data: error.response.data,
      });
    }

    if (error.request) {
      return Promise.reject({
        ...error,
        message: "Unable to connect to the server. Please check your connection.",
      });
    }

    return Promise.reject(error);
  }
);

export default api;
