import api, {
  clearAuthSession,
  getAuthSession,
} from "./api";
import useShopCountsStore from "../store/shopCountsStore";

// Customer or seller login. Returns { user, profile, session }.
export const loginUser = async ({ email, password, accountType, captchaToken }) => {
  const response = await api.post("/auth/login", {
    email,
    password,
    accountType,
    ...(captchaToken ? { captchaToken } : {}),
  });

  return response.data.data;
};

// Customer registration. Returns { user, session, message }.
export const registerCustomer = async (payload) => {
  const response = await api.post("/auth/register", payload);
  return response.data.data;
};

// Exchanges the token from the emailed link for a session.
// Returns { user, profile, session, message }.
export const verifyEmail = async ({ token, type }) => {
  const response = await api.post("/auth/verify-email", {
    token,
    ...(type ? { type } : {}),
  });

  return response.data.data;
};

// Sends a new verification link. Needs the password chosen at sign-up.
export const resendVerificationEmail = async ({ email, password }) => {
  const response = await api.post("/auth/resend-verification", {
    email,
    password,
  });

  return response.data.message;
};

// ==========================================
// GOOGLE SIGN-IN
// The one-time PKCE verifier stays in this tab's sessionStorage until
// Google sends the user back to /auth/callback.
// ==========================================

const GOOGLE_STATE_KEY = "jp-google-signin";

export const beginGoogleSignIn = async ({
  accountType = "customer",
  from = null,
  remember = false,
} = {}) => {
  const response = await api.post("/auth/google/start", { accountType });
  const { url, codeVerifier } = response.data.data;

  sessionStorage.setItem(
    GOOGLE_STATE_KEY,
    JSON.stringify({ codeVerifier, accountType, from, remember, startedAt: Date.now() })
  );

  window.location.assign(url);
};

// Reads and forgets the saved state, so a callback URL works only once.
export const takeGoogleSignInState = () => {
  const raw = sessionStorage.getItem(GOOGLE_STATE_KEY);
  sessionStorage.removeItem(GOOGLE_STATE_KEY);

  try {
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

// Returns { user, profile, session, isNewAccount }.
export const completeGoogleSignIn = async ({ code, codeVerifier, accountType }) => {
  const response = await api.post("/auth/google/callback", {
    code,
    codeVerifier,
    accountType,
  });

  return response.data.data;
};

// Ends the session on the server when possible, and always locally,
// so an expired or revoked token can never leave the user stuck signed in.
export const logoutUser = async () => {
  try {
    if (getAuthSession()?.access_token) {
      await api.post("/auth/logout");
    }
  } catch (error) {
    console.warn("Server logout failed; clearing local session.", error?.message);
  } finally {
    clearAuthSession();
    useShopCountsStore.getState().reset();
  }
};

// Sends a reset link. The server answers the same way for unknown emails.
export const requestPasswordReset = async (email) => {
  const response = await api.post("/auth/forgot-password", { email });
  return response.data.message;
};

// Sets a new password using the token from the emailed link
// (tokenHash: our Resend link; recoveryToken: Supabase's own link).
export const resetPassword = async ({ recoveryToken, tokenHash, password, confirmPassword }) => {
  const response = await api.post(
    "/auth/reset-password",
    { password, confirmPassword, ...(tokenHash ? { token: tokenHash } : {}) },
    recoveryToken
      ? { headers: { Authorization: `Bearer ${recoveryToken}` } }
      : undefined
  );

  return response.data.message;
};

// Signed-in password change. Other devices are signed out; this one stays.
export const changePassword = async ({ currentPassword, newPassword, confirmPassword }) => {
  const response = await api.post("/auth/change-password", {
    currentPassword,
    newPassword,
    confirmPassword,
  });

  return response.data.message;
};
