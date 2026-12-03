import api from "./api";

// Get the logged-in customer's cart
export const getCart = async () => {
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
  const response = await api.post("/cart/items", {
    productId,
    materialId,
    quantity,
    customization,
  });

  return response.data.data;
};

// Update cart item quantity using the cart item ID
export const updateCartItem = async (itemId, quantity) => {
  const response = await api.patch(`/cart/items/${itemId}`, {
    quantity,
  });

  return response.data.data;
};

// Remove one cart item
export const removeCartItem = async (itemId) => {
  const response = await api.delete(`/cart/items/${itemId}`);
  return response.data.data;
};

// Clear the customer's cart
export const clearCart = async () => {
  const response = await api.delete("/cart/items");
  return response.data.data;
};
