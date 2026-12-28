// One rule for customers' phone numbers: an Indian mobile number, 10 digits
// starting with 6 to 9, with or without +91.
const INDIAN_MOBILE = /^(\+91)?[6-9]\d{9}$/;
const PHONE_MESSAGE = "Enter a valid 10-digit Indian mobile number";

// Strips spaces, dashes and brackets, so "+91 83006-35597" is accepted.
const compactPhone = (value) =>
    typeof value === "string" ? value.replace(/[\s()-]/g, "") : value;

module.exports = { INDIAN_MOBILE, PHONE_MESSAGE, compactPhone };
