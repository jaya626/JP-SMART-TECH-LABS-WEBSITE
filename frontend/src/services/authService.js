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

// Sets a new password using the recovery token from the emailed link.
export const resetPassword = async ({ recoveryToken, password, confirmPassword }) => {
  const response = await api.post(
    "/auth/reset-password",
    { password, confirmPassword },
    { headers: { Authorization: `Bearer ${recoveryToken}` } }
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
