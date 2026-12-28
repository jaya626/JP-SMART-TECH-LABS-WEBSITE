// Personalised products: the seller lists what the customer must provide
// (text, photo or video) and every item on the list is mandatory. The API
// repeats all of these checks.

export const MAX_CUSTOM_FIELDS = 5;
export const MAX_TEXT_LENGTH = 500;

const MB = 1024 * 1024;

export const FIELD_TYPES = {
  text: { label: "Text" },
  image: {
    label: "Photo",
    extensions: [".jpg", ".jpeg", ".png", ".webp"],
    maxBytes: 10 * MB,
    rules: "JPG, PNG or WebP, up to 10 MB",
  },
  video: {
    label: "Video",
    extensions: [".mp4", ".webm", ".mov"],
    maxBytes: 25 * MB,
    rules: "MP4, WebM or MOV, up to 25 MB",
  },
};

export const newCustomField = (type = "image") => ({
  id: `f-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`,
  type,
  label: "",
  help: "",
  maxLength: 100,
});

// What the customer must provide ([] for a normal product).
export const requiredFields = (product) =>
  product?.is_customizable && Array.isArray(product.customization_fields)
    ? product.customization_fields
    : [];

// The customer's answers saved on a cart or order line.
export const customizationItems = (customization) =>
  Array.isArray(customization?.items) ? customization.items : [];

// Problem with a chosen file, or "".
export const fileProblem = (file, type) => {
  const rule = FIELD_TYPES[type];
  const name = file.name.toLowerCase();

  if (!rule.extensions.some((extension) => name.endsWith(extension)) || file.size > rule.maxBytes) {
    return `Choose a ${rule.label.toLowerCase()} in a supported format: ${rule.rules}.`;
  }
  return file.size === 0 ? "This file is empty. Choose another one." : "";
};

// { fieldId: message } for every detail still missing.
export const missingDetails = (fields, values) =>
  Object.fromEntries(
    fields
      .filter((field) =>
        field.type === "text" ? !String(values[field.id] || "").trim() : !values[field.id]
      )
      .map((field) => [
        field.id,
        field.type === "text"
          ? "Fill this in to add the product to your cart."
          : `Upload a ${FIELD_TYPES[field.type].label.toLowerCase()} to add the product to your cart.`,
      ])
  );
