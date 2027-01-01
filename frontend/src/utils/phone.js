// One rule for customers' phone numbers, the same as the server's: an Indian
// mobile number, 10 digits starting with 6 to 9, with or without +91.
const INDIAN_MOBILE = /^(\+91)?[6-9]\d{9}$/;

export const PHONE_MESSAGE = "Enter a valid 10-digit Indian mobile number.";

// Strips spaces, dashes and brackets, so "+91 98765-43210" is accepted.
export const compactPhone = (value) => String(value ?? "").replace(/[\s()-]/g, "");

// The saved form: a 10-digit number gets the +91 country code.
export const normalizePhone = (value) => {
  const compact = compactPhone(value);
  return /^[6-9]\d{9}$/.test(compact) ? `+91${compact}` : compact;
};

export const isValidPhone = (value) => INDIAN_MOBILE.test(compactPhone(value));
