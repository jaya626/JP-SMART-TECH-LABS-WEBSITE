import { describe, expect, it } from "vitest";

import { DEFAULT_PRICING, priceFile, priceOrder } from "../services/customPrintService";

// 100 g of PLA (₹4/g) for 5 hours (₹60/h) = ₹700 a piece.
const figures = { weightGrams: 100, printSeconds: 5 * 3600 };
const settings = (quantity = 1) => ({ material: "PLA", quantity });
const withCharges = (...extraCharges) => ({ ...DEFAULT_PRICING, extraCharges });
const orderFor = (pricing, quantity) => priceOrder([priceFile(figures, settings(quantity), pricing)], pricing);

describe("custom print price", () => {
  it("stays the same without extra charges", () => {
    expect(orderFor(DEFAULT_PRICING).total).toBe(70000 + 9900);
    expect(orderFor({ ...DEFAULT_PRICING, extraCharges: undefined }).total).toBe(79900);
  });

  it("adds electricity per print hour, also for hidden lines", () => {
    const pricing = withCharges({ name: "Electricity", per: "hour", amountPaise: 1000, show: false });
    const line = priceFile(figures, settings(2), pricing);
    expect(line.charges).toEqual([{ name: "Electricity", show: false, amount: 10000 }]);
    expect(line.total).toBe(2 * 75000);
  });

  it("counts by gram, piece, order and percent", () => {
    const pricing = withCharges(
      { name: "Waste", per: "gram", amountPaise: 50, show: true },
      { name: "Packing", per: "piece", amountPaise: 2000, show: true },
      { name: "Handling", per: "order", amountPaise: 5000, show: true },
      { name: "GST", per: "percent", percent: 18, show: true },
    );
    const order = orderFor(pricing, 2);
    const beforeTax = 2 * (70000 + 5000 + 2000) + 9900 + 5000;
    expect(order.charges.map((charge) => charge.name)).toEqual(["Handling", "GST"]);
    expect(order.charges[1].amount).toBeCloseTo(beforeTax * 0.18);
    expect(order.total).toBeCloseTo(beforeTax * 1.18);
  });

  it("covers the charges with the minimum price and the bulk discount", () => {
    const small = { weightGrams: 1, printSeconds: 360 };
    const pricing = withCharges({ name: "Packing", per: "piece", amountPaise: 1000, show: true });
    expect(priceFile(small, settings(), pricing).total).toBe(4000);
    expect(priceFile(figures, settings(10), pricing).total).toBeCloseTo(71000 * 10 * 0.95);
  });

  it("charges nothing when no file has a price yet", () => {
    const pricing = withCharges({ name: "Handling", per: "order", amountPaise: 5000, show: true });
    expect(priceOrder([null], pricing)).toMatchObject({ total: 0, charges: [] });
  });
});
