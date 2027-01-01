import { describe, expect, it } from "vitest";

import { DEFAULT_PRICING, priceFile, priceOrder } from "../services/customPrintService";

// The seller's optional fees, on top of the default price:
// 100 g of PLA (₹4/g) for 5 hours (₹60/h) = ₹700 a piece, and a setup fee.
const WITH_FEES = { ...DEFAULT_PRICING, wastagePercent: 0, deliveryChargePaise: 0, machineRatePaisePerHour: 6000, setupFeePaise: 9900 };
const figures = { weightGrams: 100, printSeconds: 5 * 3600 };
const settings = (quantity = 1) => ({ material: "PLA", quantity });
const withCharges = (...extraCharges) => ({ ...WITH_FEES, extraCharges });
const orderFor = (pricing, quantity) => priceOrder([priceFile(figures, settings(quantity), pricing)], pricing);

describe("custom print price", () => {
  it("is (weight + 5% wastage) x rate x quantity, plus one delivery charge", () => {
    const line = priceFile(figures, settings(2), DEFAULT_PRICING);
    expect(line).toMatchObject({ wastageGrams: 5, billedGrams: 105, minimumTopUp: 0, machineCost: 0 });
    expect(line.total).toBeCloseTo(105 * 400 * 2);

    const order = priceOrder([line, line], DEFAULT_PRICING);
    expect(order).toMatchObject({ deliveryCharge: 6900, setupFee: 0 });
    expect(order.total).toBeCloseTo(105 * 400 * 4 + 6900);
  });

  it("shows what a small part costs on top to reach the minimum price", () => {
    const line = priceFile({ weightGrams: 2, printSeconds: 600 }, settings(3), DEFAULT_PRICING);
    expect(line.materialCost + line.minimumTopUp).toBeCloseTo(3 * 4000);
    expect(line.total).toBeCloseTo(3 * 4000);
  });

  it("stays the same without extra charges", () => {
    expect(orderFor(WITH_FEES).total).toBe(70000 + 9900);
    expect(orderFor({ ...WITH_FEES, extraCharges: undefined }).total).toBe(79900);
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
