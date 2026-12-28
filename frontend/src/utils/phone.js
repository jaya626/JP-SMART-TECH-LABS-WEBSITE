// One rule for customers' phone numbers, the same as the server's: an Indian
// mobile number, 10 digits starting with 6 to 9, with or without +91.
const INDIAN_MOBILE = /^(\+91)?[6-9]\d{9}$/;

export const PHONE_MESSAGE = "Enter a valid 10-digit Indian mobile number.";

// Strips spaces, dashes and brackets, so "+91 98765-43210" is accepted.
export const compactPhone = (value) => String(value ?? "").replace(/[\s()-]/g, "");

export const isValidPhone = (value) => INDIAN_MOBILE.test(compactPhone(value));
