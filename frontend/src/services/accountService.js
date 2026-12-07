import api, { getAuthSession, saveAuthSession, AUTH_STORAGE_KEY } from "./api";

// ==========================================
// PROFILE
// ==========================================

export const getProfile = async () => {
  const response = await api.get("/account/profile");
  return response.data.data;
};

// Saves the name/phone and keeps the stored session's copy in step,
// so the navbar and greetings show the new name straight away.
export const updateProfile = async ({ fullName, phone }) => {
  const response = await api.patch("/account/profile", { fullName, phone });
  const profile = response.data.data;

  const session = getAuthSession();

  if (session?.access_token && profile) {
    saveAuthSession(
      {
        session,
        user: session.user,
        profile: { ...session.profile, ...profile },
      },
      { remember: Boolean(localStorage.getItem(AUTH_STORAGE_KEY)) }
    );
  }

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

export const getOrders = async () => {
  const response = await api.get("/account/orders");
  return response.data.data || [];
};
