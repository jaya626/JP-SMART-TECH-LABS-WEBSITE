import api from "./api";

// Sends the public contact form. Returns the server's confirmation message.
export const sendContactMessage = async (payload) => {
  const response = await api.post("/contact", payload);
  return response.data.message;
};
