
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
// PRODUCT REVIEWS
// Only approved reviews are public. Customers can review a product they
// have received; a new or edited review waits for seller approval.
// ==========================================

export const getProductReviews = async (productId, { limit = 20, offset = 0 } = {}) => {
  const response = await api.get(`/products/${productId}/reviews`, {
    params: { limit, offset },
  });
  return response.data.data;
};

// Customers only: { can_review, review }
export const getMyProductReview = async (productId) => {
  const response = await api.get(`/products/${productId}/reviews/mine`);
  return response.data.data;
};

export const REVIEW_MEDIA_LIMITS = {
  maxImages: 4,
  maxVideos: 1,
  imageBytes: 5 * 1024 * 1024,
  videoBytes: 25 * 1024 * 1024,
  imageTypes: [".jpg", ".jpeg", ".png", ".webp"],
  videoTypes: [".mp4", ".webm", ".mov"],
};

// images: File[], video: File | null, keepMedia: paths of attached files to
// keep (leave undefined to keep them all).
export const submitProductReview = async (
  productId,
  { rating, title, review, images = [], video = null, keepMedia },
  onProgress
) => {
  const hasFiles = images.length > 0 || video;

  if (!hasFiles && keepMedia === undefined) {
    const response = await api.post(`/products/${productId}/reviews`, {
      rating,
      title: title?.trim() || undefined,
      review: review.trim(),
    });
    return response.data.data;
  }

  const form = new FormData();
  form.append("rating", String(rating));
  if (title?.trim()) form.append("title", title.trim());
  form.append("review", review.trim());
  if (keepMedia !== undefined) form.append("keepMedia", JSON.stringify(keepMedia));
  images.forEach((file) => form.append("images", file));
  if (video) form.append("video", video);

  const response = await api.post(`/products/${productId}/reviews`, form, {
    headers: { "Content-Type": "multipart/form-data" },
    timeout: 180000,
    onUploadProgress: (event) => {
      if (onProgress && event.total) onProgress(Math.round((event.loaded / event.total) * 100));
    },
  });
  return response.data.data;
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
