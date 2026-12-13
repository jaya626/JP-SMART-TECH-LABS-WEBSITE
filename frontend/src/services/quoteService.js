import api from "./api";

// ==========================================
// CUSTOM PRINT / QUOTE REQUESTS (customer)
// The request lands in the seller's Custom Studio.
// ==========================================

export const MAX_QUOTE_FILE_BYTES = 20 * 1024 * 1024;

export const QUOTE_FILE_EXTENSIONS = [
  ".stl", ".obj", ".3mf", ".step", ".stp", ".zip",
  ".pdf", ".jpg", ".jpeg", ".png", ".webp",
];

// fields: { title, description, service, material, color, quantity, infill,
// layerHeight, notes, requiredDate, budgetRupees, estimatePaise }
export const submitQuoteRequest = async (fields, file = null, onProgress) => {
  const form = new FormData();

  Object.entries(fields).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      form.append(key, String(value));
    }
  });

  if (file) form.append("file", file);

  const response = await api.post("/service-requests", form, {
    // Axios replaces this with the browser's multipart header and boundary.
    headers: { "Content-Type": "multipart/form-data" },
    timeout: 120000,
    onUploadProgress: (event) => {
      if (onProgress && event.total) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    },
  });

  return response.data.data;
};

export const getMyQuoteRequests = async () => {
  const response = await api.get("/service-requests");
  return response.data.data || [];
};
