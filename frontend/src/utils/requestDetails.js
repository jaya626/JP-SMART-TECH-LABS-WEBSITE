// Everything a customer sent with a request, as labelled rows: shown on the
// request's card in Custom Studio and printed in its PDF (requestPdf.js).

import { REQUEST_SOURCES, requestSource } from "./requestSource";
import { formatDate, formatRupees } from "./sellerFormat";

const SERVICES = {
  "3d-model-printing": "3D model printing",
  "3d-printed-products": "Custom 3D printed product",
  "engineering-prototyping": "Engineering prototype",
  "bulk-order": "Bulk order",
  other: "Something else",
};

// Bytes as "284 KB" / "1.4 MB"; text values (older requests) pass through.
export const formatFileSize = (value) => {
  const bytes = Number(value);
  if (!Number.isFinite(bytes) || bytes <= 0) return value ? String(value) : "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const unit = (value, suffix) =>
  value === null || value === undefined || value === "" ? "" : Number.isFinite(Number(value)) ? `${value}${suffix}` : String(value);

const printOptions = (item) => [
  ["Material", item.material],
  ["Colour", item.color],
  ["Infill", unit(item.infill, "%")],
  ["Layer height", unit(item.layerHeight ?? item.layer, " mm")],
  ["Nozzle", unit(item.nozzle, " mm")],
];

const filled = (rows) => rows.filter(([, value]) => value !== null && value !== undefined && value !== "");

// Photos are shown, other files can only be downloaded.
export const isPhoto = (name) => /\.(jpe?g|png|webp)$/i.test(name || "");

export const requestFiles = (request) => {
  const requirements = request.requirements || {};
  const list = Array.isArray(requirements.files) && requirements.files.length
    ? requirements.files
    : request.attachment_path
      ? [{ name: requirements.fileName || request.attachment_path.split("/").pop(), size: requirements.fileSize }]
      : [];

  return list.map((file, index) => {
    const name = file.name || file.path?.split("/").pop() || `File ${index + 1}`;
    const pieces = Number(file.quantity) || 1;
    return {
      index,
      name,
      size: formatFileSize(file.size),
      photo: isPhoto(name),
      // Print options and figures, for 3D models from the customise page
      rows: isPhoto(name) ? [] : filled([
        ...printOptions(file),
        ["Quantity", file.quantity],
        ["Weight", file.weightGrams ? `${Math.round(file.weightGrams * pieces * 100) / 100} g` : ""],
        ["Price shown", file.pricePaise ? formatRupees(file.pricePaise) : ""],
      ]),
    };
  });
};

export const requestDetails = (request) => {
  const requirements = request.requirements || {};
  const bulk = requirements.bulk || {};
  const customer = request.customer || {};
  const items = Array.isArray(bulk.items) ? bulk.items : [];
  const notes = requirements.notes && !String(request.description || "").includes(requirements.notes) ? requirements.notes : "";

  return {
    number: request.request_number,
    title: request.title,
    source: REQUEST_SOURCES[requestSource(requirements)],
    customer: filled([
      ["Name", customer.name],
      ["Phone", bulk.phone || customer.phone],
      ["Other phone", bulk.phone && customer.phone && bulk.phone !== customer.phone ? customer.phone : ""],
      ["Email", customer.email],
      ["Organisation", bulk.companyName],
      ["GSTIN", bulk.gstin],
      ["Deliver to", bulk.deliveryCity],
    ]),
    project: filled([
      ["Sent from", `${REQUEST_SOURCES[requestSource(requirements)]} page`],
      ["Sent on", formatDate(request.submitted_at || request.created_at, true)],
      ["Service", SERVICES[requirements.service] || requirements.service || request.services?.name],
      ["Needed by", requirements.requiredDate && formatDate(requirements.requiredDate)],
      ["Quantity", requirements.quantity],
      ["Product", items.length ? "" : bulk.productName],
      ...printOptions(requirements),
      ["Customer's budget", request.estimated_budget_paise ? formatRupees(request.estimated_budget_paise) : ""],
      ["Price shown", requirements.estimatePaise ? formatRupees(requirements.estimatePaise) : ""],
      ["Reference link", bulk.referenceLink],
    ]),
    description: request.description || "",
    notes,
    items,
    itemsTotal: items.reduce((sum, item) => sum + (Number(item.totalPaise) || 0), 0),
    files: requestFiles(request),
  };
};
