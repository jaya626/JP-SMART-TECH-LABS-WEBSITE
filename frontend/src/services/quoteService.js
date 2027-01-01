import api from "./api";

// ==========================================
// CUSTOM PRINT / QUOTE REQUESTS (customer)
// The request lands in the seller's Custom Studio.
// ==========================================

export const MAX_QUOTE_FILE_BYTES = 20 * 1024 * 1024;

export const QUOTE_FILE_EXTENSIONS = [
  ".stl", ".obj", ".3mf", ".step", ".stp", ".gcode", ".zip",
  ".pdf", ".jpg", ".jpeg", ".png", ".webp",
  ".mp4", ".mov", ".webm",
];

// fields: { title, description, service, material, color, quantity, infill,
// layerHeight, notes, requiredDate, budgetRupees, estimatePaise, parts }
// picture: JPG of the models for the bill (customise page).
// file: one File, or a list of Files (sent as "files", up to 10).
export const submitQuoteRequest = async (fields, file = null, onProgress, picture = null) => {
  const form = new FormData();

  Object.entries(fields).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      form.append(key, String(value));
    }
  });

  if (Array.isArray(file)) file.forEach((item) => form.append("files", item));
  else if (file) form.append("file", file);
  if (picture) form.append("picture", picture);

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

// Bill of an approved request (the PDF is drawn in the browser).
export const getQuoteRequestInvoice = async (requestId) => {
  const response = await api.get(`/service-requests/${requestId}/invoice`);
  return response.data.data;
};

// Quotation of a request, once we have sent the price.
export const getQuoteRequestQuotation = async (requestId) => {
  const response = await api.get(`/service-requests/${requestId}/quotation`);
  return response.data.data;
};

// The customer's answer: into the cart, or back to us with what should change.
export const acceptQuotation = async (requestId) =>
  (await api.post(`/service-requests/${requestId}/accept`)).data.data;

export const askQuotationChanges = async (requestId, message) =>
  (await api.post(`/service-requests/${requestId}/changes`, { message })).data.data;

export const getMyQuoteRequests = async () => {
  const response = await api.get("/service-requests");
  return response.data.data || [];
};
