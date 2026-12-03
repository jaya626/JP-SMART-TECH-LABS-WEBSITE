
import api from "./api";

// ==========================================
// PUBLIC PRODUCT APIs
// ==========================================

// Get all products with optional filters
export const getProducts = async (params = {}) => {
  const response = await api.get("/products", { params });
  return response.data;
};

// Get a single product by ID
export const getProductById = async (productId) => {
  const response = await api.get(`/products/${productId}`);
  return response.data;
};

// ==========================================
// SELLER PRODUCT APIs
// Requires seller/admin authentication
// ==========================================

// Create a product
export const createProduct = async (productData) => {
  const response = await api.post("/products", productData);
  return response.data;
};

// Update a product
export const updateProduct = async (productId, productData) => {
  const response = await api.patch(
    `/products/${productId}`,
    productData
  );
  return response.data;
};

// Archive a product
export const archiveProduct = async (productId) => {
  const response = await api.delete(`/products/${productId}`);
  return response.data;
};
