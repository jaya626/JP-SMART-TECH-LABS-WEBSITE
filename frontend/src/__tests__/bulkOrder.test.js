import { describe, expect, it } from "vitest";

import { fixQuantity, MAX_BULK_PRODUCTS, offerSteps, priceItem, readItems, writeItems } from "../components/bulk/bulkOrder";

const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const params = (text) => new URLSearchParams(text);
const tiers = [{ minQty: 10, percent: 5 }, { minQty: 50, percent: 10 }, { minQty: 100, percent: 15 }];

describe("bulk order", () => {
  it("keeps the chosen products in the address", () => {
    const items = [{ productId: id(1), quantity: 20 }, { productId: id(2), quantity: 150 }];
    expect(readItems(params({ items: writeItems(items) }))).toEqual(items);
  });

  it("starts with the product the customer came from", () => {
    expect(readItems(params({ product: id(3) }))).toEqual([{ productId: id(3), quantity: 20 }]);
  });

  it("ignores broken entries and too many products", () => {
    expect(readItems(params({ items: `x:20,${id(1)}:3` }))).toEqual([{ productId: id(1), quantity: 20 }]);
    const many = Array.from({ length: 30 }, (_, n) => ({ productId: id(n), quantity: 20 }));
    expect(readItems(params({ items: writeItems(many) }))).toHaveLength(MAX_BULK_PRODUCTS);
  });

  it("puts quantities right", () => {
    expect([fixQuantity("5"), fixQuantity(""), fixQuantity("42.4"), fixQuantity(1e9)]).toEqual([20, 20, 42, 100000]);
  });

  it("takes the offer off the sale price", () => {
    const product = { base_price_paise: 50000, sale_price_paise: 40000 };
    expect(priceItem(product, 100, tiers)).toEqual({ pricePaise: 40000, percent: 15, totalPaise: 3400000 });
  });

  it("lists the offers from 20 pieces up", () => {
    expect(offerSteps(tiers)).toEqual([
      { from: 20, to: 49, percent: 5 },
      { from: 50, to: 99, percent: 10 },
      { from: 100, to: null, percent: 15 },
    ]);
    expect(offerSteps([])).toEqual([]);
  });
});
