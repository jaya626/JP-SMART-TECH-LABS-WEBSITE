import { describe, expect, it } from "vitest";
import { formatRupees, fromPaise, titleCase, toDateInput, toPaise } from "../utils/sellerFormat";

describe("sellerFormat", () => {
  it("converts rupees to paise without float drift", () => {
    expect(toPaise("19.99")).toBe(1999);
    expect(toPaise(0.1 + 0.2)).toBe(30);
    expect(toPaise("")).toBeNull();
    expect(toPaise("abc")).toBeNull();
  });

  it("converts paise back to rupees for inputs", () => {
    expect(fromPaise(1999)).toBe(19.99);
    expect(fromPaise(null)).toBe("");
  });

  it("formats rupees with optional decimals", () => {
    expect(formatRupees(150000)).toBe("₹1,500");
    expect(formatRupees(150000, { decimals: true })).toBe("₹1,500.00");
  });

  it("builds date-input values and title case", () => {
    expect(toDateInput(new Date(2026, 0, 5))).toBe("2026-01-05");
    expect(toDateInput("not a date")).toBe("");
    expect(titleCase("out_for_delivery")).toBe("Out For Delivery");
  });
});
