import api from "./api";

// Get the logged-in customer's wishlist
export const getWishlist = async () => {
  const response = await api.get("/wishlist");
  return response.data.data;
};

// Add a product to the wishlist
export const addWishlistItem = async (productId) => {
  const response = await api.post("/wishlist/items", {
    productId,
  });

  return response.data.data;
};

// Remove a product using its product ID
export const removeWishlistItem = async (productId) => {
  const response = await api.delete(`/wishlist/items/${productId}`);
  return response.data.data;
};

// Clear the customer's wishlist
export const clearWishlist = async () => {
  const response = await api.delete("/wishlist/items");
  return response.data.data;
};
