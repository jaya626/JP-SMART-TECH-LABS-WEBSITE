import api from "./api";

// Active offer slides for the home page ([] when there are none).
export const getPromoBanners = async () => {
  const response = await api.get("/promotions/banners");
  return Array.isArray(response.data?.data) ? response.data.data : [];
};

// Facts about the store that public pages may state: { gstInvoices: bool }.
export const getStoreInfo = async () => {
  const response = await api.get("/promotions/store");
  return response.data?.data || {};
};

export default { getPromoBanners, getStoreInfo };
