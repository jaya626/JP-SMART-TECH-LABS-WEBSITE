import api from "./api";

// Prices the cart on the server for an address and coupon.
export const getCheckoutQuote = async ({ postalCode, city, state, couponCode } = {}) => {
  const response = await api.post("/checkout/quote", { postalCode, city, state, couponCode });
  return response.data.data;
};

// Creates the order. For online payment the response carries the Razorpay details.
export const placeOrder = async ({ addressId, paymentMethod, couponCode, notes }) => {
  const response = await api.post("/checkout/orders", { addressId, paymentMethod, couponCode, notes });
  return response.data.data;
};

export const verifyOnlinePayment = async (orderId, { razorpayOrderId, razorpayPaymentId, razorpaySignature }) => {
  const response = await api.post(`/checkout/orders/${orderId}/payment/verify`, {
    razorpayOrderId,
    razorpayPaymentId,
    razorpaySignature,
  });
  return response.data.data;
};

export const cancelOnlinePayment = async (orderId) => {
  const response = await api.post(`/checkout/orders/${orderId}/payment/cancel`);
  return response.data.data;
};

// Loads Razorpay's checkout script once.
let razorpayScript = null;
export const loadRazorpay = () => {
  if (window.Razorpay) return Promise.resolve(window.Razorpay);

  if (!razorpayScript) {
    razorpayScript = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.async = true;
      script.onload = () => resolve(window.Razorpay);
      script.onerror = () => {
        razorpayScript = null;
        reject(new Error("Unable to load the payment window. Check your connection and try again."));
      };
      document.body.appendChild(script);
    });
  }

  return razorpayScript;
};
