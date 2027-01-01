import api from "./api";

// All calls go to /api/v1/seller (seller or admin accounts only)
// unless noted. Each returns the response's `data`.
const get = async (url, params) => (await api.get(url, { params })).data.data;
const post = async (url, body, config) => (await api.post(url, body, config)).data.data;
const patch = async (url, body) => (await api.patch(url, body)).data.data;
const put = async (url, body) => (await api.put(url, body)).data.data;
const remove = async (url) => (await api.delete(url)).data.data;

// Notifications (bell, and Settings > Notifications)
export const getSellerNotifications = () => get("/seller/notifications");
export const markNotificationsRead = (id) => post("/seller/notifications/read", id ? { id } : {});
export const getNotificationChannels = () => get("/seller/notifications/channels");
// Notifications on this phone or computer: { key }, then the browser's subscription.
export const getDeviceKey = () => get("/seller/notifications/device-key");
export const saveDevice = ({ endpoint, keys }) => post("/seller/notifications/devices", { endpoint, keys });
export const removeDevice = (endpoint) => post("/seller/notifications/devices/remove", { endpoint });
// Finds the Telegram chat that pressed Start with this code: { chatId, name }.
export const connectTelegram = (code) => post("/seller/notifications/telegram/connect", { code });
export const sendTestNotification = (channel) => post("/seller/notifications/test", { channel });

// Dashboard
export const getSellerDashboard = () => get("/seller/dashboard");

// Products (create/update/archive and images use the product API)
export const getSellerProducts = () => get("/seller/products");
export const createSellerProduct = (product) => post("/products", product);
export const updateSellerProduct = (productId, product) => patch(`/products/${productId}`, product);
export const archiveSellerProduct = (productId) => remove(`/products/${productId}`);
export const getMaterials = () => get("/products/materials");

export const uploadProductImages = (productId, files) => {
  const form = new FormData();
  files.forEach((file) => form.append("images", file));
  return post(`/products/${productId}/images`, form, {
    headers: { "Content-Type": "multipart/form-data" },
    timeout: 60000,
  });
};
export const deleteProductImage = (productId, imageId) => remove(`/products/${productId}/images/${imageId}`);
export const setPrimaryProductImage = (productId, imageId) => patch(`/products/${productId}/images/${imageId}/primary`);
export const reorderProductImages = (productId, imageIds) => patch(`/seller/products/${productId}/images/order`, { imageIds });

// Inventory
export const getInventory = () => get("/seller/inventory");
export const getStockMovements = (productId) => get(`/seller/inventory/${productId}/movements`);
export const adjustStock = (productId, { mode, quantity, reason }) =>
  post(`/seller/inventory/${productId}/adjust`, { mode, quantity, reason });
export const updateStockSettings = (productId, settings) => patch(`/seller/inventory/${productId}`, settings);

// Categories
export const getSellerCategories = () => get("/seller/categories");
export const createCategory = (category) => post("/seller/categories", category);
export const updateCategory = (categoryId, category) => patch(`/seller/categories/${categoryId}`, category);
export const deleteCategory = (categoryId) => remove(`/seller/categories/${categoryId}`);
export const uploadCategoryImage = (categoryId, file) => {
  const form = new FormData();
  form.append("image", file);
  return post(`/seller/categories/${categoryId}/image`, form, {
    headers: { "Content-Type": "multipart/form-data" },
    timeout: 60000,
  });
};

// Coupons
export const getCoupons = () => get("/seller/coupons");
export const createCoupon = (coupon) => post("/seller/coupons", coupon);
export const updateCoupon = (couponId, coupon) => patch(`/seller/coupons/${couponId}`, coupon);
export const deleteCoupon = (couponId) => remove(`/seller/coupons/${couponId}`);

// Announcing one coupon or home page offer to the customers.
// Overview: { last: { [id]: latest announcement }, audience }.
export const getAnnouncements = () => get("/seller/announcements");
export const sendAnnouncement = (announcement) =>
  post("/seller/announcements", announcement, { timeout: 120000 });

// Inbox
export const getInboxMessages = () => get("/seller/inbox");
export const updateInboxMessage = (messageId, changes) => patch(`/seller/inbox/${messageId}`, changes);

// Reviews
export const getSellerReviews = () => get("/seller/reviews");
export const updateSellerReview = (reviewId, changes) => patch(`/seller/reviews/${reviewId}`, changes);

// Custom Studio
export const getCustomRequests = () => get("/seller/custom-requests");
export const updateCustomRequest = (requestId, changes) => patch(`/seller/custom-requests/${requestId}`, changes);
export const getCustomRequestInvoice = (requestId) => get(`/seller/custom-requests/${requestId}/invoice`);
export const getCustomRequestQuotation = (requestId) => get(`/seller/custom-requests/${requestId}/quotation`);
// The quotation filled in from what the customer sent, its PDF data, and a
// picture for one of its items.
export const getQuotationDraft = (requestId) => get(`/seller/custom-requests/${requestId}/quotation/draft`);
export const previewQuotation = (requestId, quotation) => post(`/seller/custom-requests/${requestId}/quotation/preview`, quotation);
export const uploadQuotationImage = (requestId, image) => {
  const form = new FormData();
  form.append("image", image);
  return post(`/seller/custom-requests/${requestId}/quotation/images`, form, multipart);
};
export const getCustomRequestFileUrl = (requestId, fileIndex = 0) =>
  get(`/seller/custom-requests/${requestId}/attachment${fileIndex ? `?file=${fileIndex}` : ""}`);

// Home page offer banners (shown on the Coupons page)
const bannerForm = (banner, image) => {
  const form = new FormData();
  Object.entries(banner || {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null) form.append(key, String(value));
  });
  if (image) form.append("image", image);
  return form;
};
const multipart = { headers: { "Content-Type": "multipart/form-data" }, timeout: 60000 };
export const getBanners = () => get("/seller/banners");
export const createBanner = (banner, image) => post("/seller/banners", bannerForm(banner, image), multipart);
export const updateBanner = async (bannerId, banner, image) =>
  (await api.patch(`/seller/banners/${bannerId}`, bannerForm(banner, image), multipart)).data.data;
export const deleteBanner = (bannerId) => remove(`/seller/banners/${bannerId}`);

// Orders
export const getSellerOrders = () => get("/seller/orders");
export const getSellerOrder = (orderId) => get(`/seller/orders/${orderId}`);
export const getSellerOrderInvoice = (orderId) => get(`/seller/orders/${orderId}/invoice`);
// Links to the photos and videos sent with a personalised order (valid one hour).
export const getSellerOrderFiles = (orderId) => get(`/seller/orders/${orderId}/customization-files`);
export const updateOrderStatus = (orderId, body) => patch(`/seller/orders/${orderId}/status`, body);
export const updateOrderShipment = (orderId, body) => patch(`/seller/orders/${orderId}/shipment`, body);
// Refunds through Razorpay; leave amountPaise out to refund everything still unrefunded.
export const refundOrder = (orderId, body) => post(`/seller/orders/${orderId}/refund`, body);

// Payments
export const getSellerPayments = () => get("/seller/payments");

// Analytics and expenses
export const getAnalytics = (period) => get("/seller/analytics", { period });
export const createExpense = (expense) => post("/seller/expenses", expense);
export const updateExpense = (expenseId, expense) => patch(`/seller/expenses/${expenseId}`, expense);
export const deleteExpense = (expenseId) => remove(`/seller/expenses/${expenseId}`);

// Store settings, delivery zones, profile
export const getStoreSettings = () => get("/seller/settings");
export const saveStoreSetting = (key, value) => put(`/seller/settings/${key}`, value);
export const getDeliveryZones = () => get("/seller/delivery-zones");
export const createDeliveryZone = (zone) => post("/seller/delivery-zones", zone);
export const updateDeliveryZone = (zoneId, zone) => patch(`/seller/delivery-zones/${zoneId}`, zone);
export const deleteDeliveryZone = (zoneId) => remove(`/seller/delivery-zones/${zoneId}`);
export const getSellerProfile = () => get("/seller/profile");
export const updateSellerProfile = (profile) => patch("/seller/profile", profile);
