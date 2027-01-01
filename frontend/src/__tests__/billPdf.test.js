import { describe, expect, test } from "vitest";
import { billAmount, billDetails, billRate, pictureDetails } from "../utils/billPdf";

describe("bill wording", () => {
  test("amounts show paise only when there are some", () => {
    expect(billAmount(47000)).toBe("₹ 470");
    expect(billAmount(12345650)).toBe("₹ 1,23,456.50");
  });

  test("custom prints are rated per gram, products per piece", () => {
    expect(billRate({ amountPaise: 47000, weightGrams: 94 }, true)).toBe("5");
    expect(billRate({ amountPaise: 47000, weightGrams: 0 }, true)).toBe("-");
    expect(billRate({ unitPaise: 49900, amountPaise: 99800, weightGrams: 300 }, false)).toBe("499");
  });

  test("a custom print's bill makes no claim about payment", () => {
    const labels = billDetails({ kind: "custom", invoiceNumber: "A", orderNumber: "CR-1", invoiceDate: "2026-12-18", paymentStatus: null }).map(([label]) => label);
    expect(labels).toEqual(["Bill No.", "Date", "Request No."]);
  });

  test("an order's bill shows payment and delivery", () => {
    const rows = Object.fromEntries(billDetails({
      kind: "order", invoiceNumber: "A", orderNumber: "JP1", invoiceDate: "2026-12-18", paymentStatus: "pending", paymentMethod: "cod",
      shipment: { estimatedDeliveryAt: "2026-12-20" },
    }));
    expect(rows).toMatchObject({ Payment: "Unpaid (Cash on Delivery)", Delivery: "By 20 Dec 2026" });
  });

  test("picture details name the parts and supports", () => {
    const rows = Object.fromEntries(pictureDetails({ parts: [{}, {}], quantity: 2, weightGrams: 89.1, supportGrams: 2.3, material: "PETG" }, true));
    expect(rows).toMatchObject({ Part: "2 different parts", Weight: "89.1 g", Supports: "2.3 g of this weight, removed after printing" });
  });
});
