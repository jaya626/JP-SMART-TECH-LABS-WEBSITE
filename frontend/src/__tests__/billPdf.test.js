import { describe, expect, test } from "vitest";
import { billAmount, billDetails, billFileName, billRate, pictureDetails, weightRows } from "../utils/billPdf";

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

  test("a quotation shows the wastage and rates the price over both weights", () => {
    const item = { amountPaise: 52500, weightGrams: 100, wastageGrams: 5, wastagePercent: 5 };
    expect(weightRows([item])).toEqual([["Weight", "100 g"], ["Wastage (5%)", "5 g"]]);
    expect(billRate(item, true)).toBe("5");
    expect(weightRows([{ weightGrams: 100 }])).toEqual([]);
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

  test("an online payment shows its ID, Cash on Delivery has none", () => {
    const bill = { kind: "order", invoiceNumber: "A", orderNumber: "JP1", invoiceDate: "2026-12-18", paymentStatus: "paid", paymentMethod: "upi" };
    expect(Object.fromEntries(billDetails({ ...bill, paymentId: "pay_1" }))["Payment ID"]).toBe("pay_1");
    expect(billDetails({ ...bill, paymentMethod: "cod", paymentId: "" }).map(([label]) => label)).not.toContain("Payment ID");
  });

  test("the file is named after the invoice, without slashes", () => {
    expect(billFileName({ invoiceNumber: "BILL/JP/26-27/270101-48213" })).toBe("Bill_BILL-JP-26-27-270101-48213.pdf");
    expect(billFileName({ quotationNumber: "QUO/JP/26-27/270101-48213" })).toBe("Quotation_QUO-JP-26-27-270101-48213.pdf");
  });

  test("a quotation shows its number and how long it is valid", () => {
    const rows = billDetails({ kind: "custom", quotationNumber: "QUO/JP/26-27/270101-48213", orderNumber: "CR-1", invoiceDate: "2027-01-01", validUntil: "2027-01-15T18:29:59Z" });
    expect(rows).toEqual([["Quotation No.", "QUO/JP/26-27/270101-48213"], ["Date", "01 Jan 2027"], ["Valid Until", "15 Jan 2027"]]);
  });

  test("picture details name the parts and supports", () => {
    const rows = Object.fromEntries(pictureDetails({ parts: [{}, {}], quantity: 2, weightGrams: 89.1, supportGrams: 2.3, material: "PETG" }, true));
    expect(rows).toMatchObject({ Part: "2 different parts", Weight: "89.1 g", Supports: "2.3 g of this weight, removed after printing" });
  });
});
