import { describe, expect, test } from "vitest";
import { addressLines, amountToCollect, code39Pattern, paymentLabel, rupees } from "../utils/orderDocuments";

describe("invoice and label helpers", () => {
  test("formats rupees for the PDF fonts", () => {
    expect(rupees(101180)).toBe("Rs. 1,011.80");
    expect(rupees(0)).toBe("Rs. 0.00");
  });

  test("builds address lines without blanks", () => {
    expect(
      addressLines({ addressLine1: "12 Main Road", addressLine2: "", city: "Coimbatore", state: "Tamil Nadu", pincode: "641032", country: "India" })
    ).toEqual(["12 Main Road", "Coimbatore, Tamil Nadu - 641032", "India"]);
  });

  test("cash to collect only for unpaid Cash on Delivery orders", () => {
    expect(amountToCollect({ paymentMethod: "cod", paymentStatus: "pending", totalPaise: 50000 })).toBe(50000);
    expect(amountToCollect({ paymentMethod: "cod", paymentStatus: "paid", totalPaise: 50000 })).toBe(0);
    expect(amountToCollect({ paymentMethod: "online", paymentStatus: "paid", totalPaise: 50000 })).toBe(0);
  });

  test("payment label", () => {
    expect(paymentLabel({ paymentMethod: "cod", paymentStatus: "pending" })).toBe("Cash on Delivery - Not paid yet");
  });

  test("Code 39 barcode has start/stop characters and drops unsupported ones", () => {
    const pattern = code39Pattern("jp-2026/01");
    expect(pattern).toHaveLength("*JP-202601*".length);
    expect(pattern.every((symbol) => /^[nw]{9}$/.test(symbol))).toBe(true);
    expect(pattern[0]).toBe(pattern[pattern.length - 1]);
  });
});
