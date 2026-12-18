
import axios from "axios";

// ==========================================
// API CONFIGURATION
// ==========================================

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  "http://localhost:5000/api/v1"
).replace(/\/$/, "");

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

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    "Content-Type": "application/json",
  },
});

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
  window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
};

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

// remember = true keeps the session after the browser closes.
export const saveAuthSession = ({ session, user, profile }, { remember = false } = {}) => {
  const authSession = {
    access_token: session.access_token,
    refresh_token: session.refresh_token,
    expires_at: session.expires_at,
    token_type: session.token_type,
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

// A stored session with the fields every protected page relies on.
export const isUsableSession = (session) =>
  Boolean(
    session?.access_token &&
    session?.user?.id &&
    session?.profile?.role &&
    session.profile.is_active === true
  );

export const isSessionExpired = (session, skewSeconds = 0) =>
  Boolean(
    session?.expires_at &&
    session.expires_at - skewSeconds <= Math.floor(Date.now() / 1000)
  );

// Where a signed-in account belongs by default.
export const getHomePathForRole = (role) => {
  if (role === "seller") return "/seller/dashboard";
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

  if (!current?.refresh_token) {
    return Promise.resolve(null);
  }

  const remember = Boolean(localStorage.getItem(AUTH_STORAGE_KEY));

  refreshPromise = axios
    .post(
      `${API_BASE_URL}/auth/refresh`,
      { refreshToken: current.refresh_token },
      { timeout: 15000 }
    )
    .then((response) => {
      const { session, user, profile } = response.data?.data || {};

      if (!session?.access_token || !session?.refresh_token || !profile) {
        clearAuthSession();
        return null;
      }

      return saveAuthSession({ session, user, profile }, { remember });
    })
    .catch((error) => {
      // Rejected refresh token: the session is over. Network problems
      // keep the stored session so a later retry can still succeed.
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
    // Requests that set their own token (e.g. password reset) or public
    // auth endpoints are sent as-is.
    if (config.headers?.Authorization || isPublicAuthRequest(config)) {
      return config;
    }

    let session = getAuthSession();

    // Refresh an expired access token before sending the request.
    if (session?.refresh_token && isSessionExpired(session, EXPIRY_SKEW_SECONDS)) {
      session = (await refreshAuthSession()) || getAuthSession();
    }

    if (session?.access_token) {
      config.headers.Authorization = `Bearer ${session.access_token}`;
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
  (response) => response,
  async (error) => {
    const config = error.config;

    if (shouldRetryRead(error)) {
      config._readRetries = (config._readRetries || 0) + 1;
      config.timeout = Math.max(config.timeout || 0, RETRY_TIMEOUT_MS);
      await new Promise((resolve) => setTimeout(resolve, 1500 * config._readRetries));
      return api(config);
    }

    // Access token rejected: refresh once and retry the request.
    if (
      error.response?.status === 401 &&
      config &&
      !config._retriedAfterRefresh &&
      !isPublicAuthRequest(config) &&
      getAuthSession()?.refresh_token
    ) {
      config._retriedAfterRefresh = true;

      const refreshed = await refreshAuthSession();

      if (refreshed?.access_token) {
        config.headers.Authorization = `Bearer ${refreshed.access_token}`;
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
