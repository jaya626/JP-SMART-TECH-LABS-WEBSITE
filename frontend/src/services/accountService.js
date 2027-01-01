import api, { getAuthSession, saveAuthSession, AUTH_STORAGE_KEY, isSignedIn } from "./api";

// ==========================================
// PROFILE
// ==========================================

export const getProfile = async () => {
  const response = await api.get("/account/profile");
  return response.data.data;
};

// Keeps the stored session's copy of the profile in step, so the navbar and
// greetings show changes straight away.
export const keepProfileInSession = (profile) => {
  const session = getAuthSession();
  if (!isSignedIn(session) || !profile) return;

  saveAuthSession(
    { session, user: session.user, profile: { ...session.profile, ...profile } },
    { remember: Boolean(localStorage.getItem(AUTH_STORAGE_KEY)) }
  );
};

export const updateProfile = async ({ fullName, phone, organisation }) => {
  const response = await api.patch("/account/profile", { fullName, phone, organisation });
  const profile = response.data.data;
  keepProfileInSession(profile);
  return profile;
};

// ==========================================
// ADDRESSES
// ==========================================

export const getAddresses = async () => {
  const response = await api.get("/account/addresses");
  return response.data.data || [];
};

export const createAddress = async (address) => {
  const response = await api.post("/account/addresses", address);
  return response.data.data;
};

export const updateAddress = async (addressId, address) => {
  const response = await api.patch(`/account/addresses/${addressId}`, address);
  return response.data.data;
};

export const setDefaultAddress = async (addressId) => {
  const response = await api.patch(`/account/addresses/${addressId}/default`);
  return response.data.data;
};

export const deleteAddress = async (addressId) => {
  const response = await api.delete(`/account/addresses/${addressId}`);
  return response.data.data;
};

// ==========================================
// ORDERS
// ==========================================

// Invoice data for a confirmed order (the PDF is drawn in the browser).
export const getOrderInvoice = async (orderId) => {
  const response = await api.get(`/account/orders/${orderId}/invoice`);
  return response.data?.data;
};

export const getOrders = async () => {
  const response = await api.get("/account/orders");
  return response.data.data || [];
};

// Only pending/confirmed orders that have not been paid can be cancelled;
// the server enforces this and explains why when it refuses.
export const cancelOrder = async (orderId, reason = "") => {
  const response = await api.post(`/account/orders/${orderId}/cancel`, {
    reason: reason.trim() || undefined,
  });
  return response.data.data;
};

// ==========================================
// NOTIFICATIONS
// ==========================================

export const getNotifications = async () => (await api.get("/account/notifications")).data.data;

// One notification, or all of them when no id is given.
export const markNotificationsRead = async (id) =>
  (await api.post("/account/notifications/read", id ? { id } : {})).data.data;

// { offersEmail, offersWeb }
export const getNotificationPreferences = async () => (await api.get("/account/notification-preferences")).data.data;
export const saveNotificationPreferences = async ({ offersEmail, offersWeb }) =>
  (await api.put("/account/notification-preferences", { offersEmail, offersWeb })).data.data;

// From the signed link in an offer email; works signed out.
export const stopOfferEmails = async (userId, token) =>
  (await api.post("/notifications/unsubscribe", null, { params: { u: userId, t: token } })).data.data;
