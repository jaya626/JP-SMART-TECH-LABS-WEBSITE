
import axios from "axios";

// ==========================================
// API CONFIGURATION
// ==========================================

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  "http://localhost:5000/api/v1"
).replace(/\/$/, "");

export const AUTH_STORAGE_KEY = "jp_auth_session";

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
// GET AUTHENTICATION SESSION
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

// ==========================================
// REQUEST INTERCEPTOR
// AUTOMATIC BEARER TOKEN ATTACHMENT
// ==========================================

api.interceptors.request.use(
  (config) => {
    const session = getAuthSession();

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

api.interceptors.response.use(
  (response) => response,
  (error) => {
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
