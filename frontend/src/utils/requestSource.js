// The page a custom request was sent from, for the seller's Custom Studio.
export const REQUEST_SOURCES = {
  quotation: "Quotation",
  bulk: "Bulk order",
  customise: "Customise",
};

// Read from what the request holds, so older requests are marked too: only the
// customise page sends print options (material, layer height) with the files.
export const requestSource = (requirements) => {
  if (requirements?.service === "bulk-order") return "bulk";
  const files = Array.isArray(requirements?.files) ? requirements.files : [];
  const hasPrintOptions = [requirements, ...files].some((item) => item?.material || item?.layerHeight);
  return hasPrintOptions ? "customise" : "quotation";
};
