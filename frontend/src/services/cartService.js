import api, { AUTH_CHANGE_EVENT, getAuthSession, isSignedIn } from "./api";
import {
  addGuestItem,
  buildGuestCart,
  clearGuestItems,
  guestItemsForMerge,
  readGuestItems,
  removeGuestItem,
  updateGuestItem,
} from "./guestCart";

// ==========================================
// CART
// Signed-in customers: the cart on the server (the source of truth).
// Signed-out visitors: a guest cart in this browser (see guestCart.js),
// merged into the account cart right after they sign in.
// ==========================================

const isGuest = () => !isSignedIn(getAuthSession());

const isCustomer = () => {
  const session = getAuthSession();
  return isSignedIn(session) && session.profile.role === "customer";
};

// ---------- guest cart merge ----------

let mergePromise = null;

// Moves the guest cart into the signed-in customer's cart. Same product and
// material become one line (the larger quantity is kept, so nothing is
// counted twice); products that can no longer be bought are skipped. On a
// network error the guest cart is kept and merged on the next visit.
export const mergeGuestCart = () => {
  if (mergePromise) return mergePromise;
  if (!isCustomer()) return Promise.resolve(null);

  const items = guestItemsForMerge();
  if (items.length === 0) return Promise.resolve(null);

  mergePromise = api
    .post("/cart/merge", { items })
    .then((response) => {
      clearGuestItems();
      return response.data.data;
    })
    .catch((error) => {
      // A refused merge (bad data) will never succeed: drop the guest cart.
      if (error?.status >= 400 && error?.status < 500) clearGuestItems();
      return null;
    })
    .finally(() => {
      mergePromise = null;
    });

  return mergePromise;
};

if (typeof window !== "undefined") {
  window.addEventListener(AUTH_CHANGE_EVENT, () => {
    if (isCustomer() && readGuestItems().length > 0) mergeGuestCart();
  });
}

// ---------- cart API ----------

// The current cart. Waits for a sign-in merge still running, so the cart
// and checkout pages never show the account cart without the guest items.
export const getCart = async () => {
  if (isGuest()) return buildGuestCart();

  if (mergePromise) await mergePromise;
  else if (readGuestItems().length > 0) await mergeGuestCart();

  const response = await api.get("/cart");
  return response.data.data;
};

// Add a product to the cart
export const addCartItem = async ({
  productId,
  materialId = null,
  quantity = 1,
  customization = {},
}) => {
  if (isGuest()) return addGuestItem({ productId, materialId, quantity, customization });

  const response = await api.post("/cart/items", {
    productId,
    materialId,
    quantity,
    customization,
  });

  return response.data.data;
};

// Add a personalised product. values: { fieldId: text or File }.
// Files belong to an account, so this needs a signed-in customer.
export const addCustomCartItem = async (
  { productId, materialId = null, quantity = 1, values },
  onProgress
) => {
  const form = new FormData();
  const texts = {};

  form.append("productId", productId);
  if (materialId) form.append("materialId", materialId);
  form.append("quantity", String(quantity));

  Object.entries(values).forEach(([fieldId, value]) => {
    if (value instanceof File) form.append(fieldId, value);
    else texts[fieldId] = value;
  });
  form.append("texts", JSON.stringify(texts));

  const response = await api.post("/cart/items/custom", form, {
    headers: { "Content-Type": "multipart/form-data" },
    // A video on a slow mobile connection takes a while.
    timeout: 5 * 60 * 1000,
    onUploadProgress: (event) => {
      if (onProgress && event.total) onProgress(Math.round((event.loaded / event.total) * 100));
    },
  });

  return response.data.data;
};

// Update cart item quantity using the cart item ID
export const updateCartItem = async (itemId, quantity) => {
  if (isGuest()) return updateGuestItem(itemId, quantity);

  const response = await api.patch(`/cart/items/${itemId}`, {
    quantity,
  });

  return response.data.data;
};

// Remove one cart item
export const removeCartItem = async (itemId) => {
  if (isGuest()) return removeGuestItem(itemId);

  const response = await api.delete(`/cart/items/${itemId}`);
  return response.data.data;
};

// Clear the cart
export const clearCart = async () => {
  if (isGuest()) return clearGuestItems();

  const response = await api.delete("/cart/items");
  return response.data.data;
};
