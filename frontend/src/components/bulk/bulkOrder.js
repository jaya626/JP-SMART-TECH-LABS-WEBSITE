// Rules and price maths of the bulk order page. The server works the offer out
// again from its own prices (serviceRequest.service.js).

import { bulkPercentFor } from "../../services/customPrintService";

export const BULK_MIN_QUANTITY = 20;
export const BULK_MAX_QUANTITY = 100000;
export const MAX_BULK_PRODUCTS = 20;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const fixQuantity = (value) =>
  Math.min(BULK_MAX_QUANTITY, Math.max(BULK_MIN_QUANTITY, Math.round(Number(value)) || BULK_MIN_QUANTITY));

// The chosen products live in the address (?items=<id>:<quantity>,...), so they
// survive logging in, going back and sharing the page.
export const readItems = (params) => {
  const items = new Map();
  for (const entry of (params.get("items") || "").split(",")) {
    const [id, quantity] = entry.split(":");
    if (UUID.test(id) && items.size < MAX_BULK_PRODUCTS) items.set(id.toLowerCase(), fixQuantity(quantity));
  }
  // From a product page: ?product=<id>
  const product = params.get("product");
  if (!items.size && UUID.test(product || "")) items.set(product.toLowerCase(), BULK_MIN_QUANTITY);
  return [...items].map(([productId, quantity]) => ({ productId, quantity }));
};

export const writeItems = (items) => items.map(({ productId, quantity }) => `${productId}:${quantity}`).join(",");

export const shopPricePaise = (product) => {
  const base = Number(product?.base_price_paise) || 0;
  const sale = Number(product?.sale_price_paise) || 0;
  return sale > 0 && sale < base ? sale : base;
};

// What one product costs at this quantity, with the bulk offer.
export const priceItem = (product, quantity, tiers) => {
  const pricePaise = shopPricePaise(product);
  const percent = bulkPercentFor(quantity, tiers);
  return { pricePaise, percent, totalPaise: Math.round(pricePaise * quantity * (1 - percent / 100)) };
};

// The seller's discount steps as they apply to bulk orders (20 pieces and up):
// [{ from, to, percent }], to = null for the last.
export const offerSteps = (tiers = []) => {
  const starts = [...new Set([BULK_MIN_QUANTITY, ...tiers.map((tier) => tier.minQty).filter((min) => min > BULK_MIN_QUANTITY)])]
    .sort((a, b) => a - b);
  const steps = [];
  for (const from of starts) {
    const percent = bulkPercentFor(from, tiers);
    if (percent > 0 && percent !== steps.at(-1)?.percent) steps.push({ from, percent });
  }
  return steps.map((step, index) => ({ ...step, to: steps[index + 1] ? steps[index + 1].from - 1 : null }));
};
