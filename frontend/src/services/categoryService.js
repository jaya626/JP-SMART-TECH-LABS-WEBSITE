
import api from "./api";

/**
 * Fetch all active product categories.
 */
export const getCategories = async () => {
  const response = await api.get("/categories");
  return response.data;
};

export default {
  getCategories,
};
