import { describe, expect, it } from "vitest";
import {
  formatPaise,
  orderNumber,
  orderTitle,
  paymentLabel,
  statusLabel,
} from "../utils/orderFormat";

describe("orderFormat", () => {
  it("formats paise as rupees", () => {
    expect(formatPaise(123456)).toBe("₹1,234.56");
    expect(formatPaise(50000)).toBe("₹500");
    expect(formatPaise(null)).toBe("₹0");
  });

  it("labels order and payment statuses", () => {
    expect(statusLabel("shipped")).toBe("Shipped");
    expect(statusLabel("on_hold")).toBe("On_hold");
    expect(statusLabel(undefined)).toBe("—");
    expect(paymentLabel("partially_refunded")).toBe("Partially refunded");
    expect(paymentLabel("")).toBe("—");
  });

  it("summarises an order's items", () => {
    expect(orderTitle({ order_items: [] })).toBe("Order");
    expect(orderTitle({ order_items: [{ product_name: "Vase" }] })).toBe("Vase");
    expect(
      orderTitle({ order_items: [{ product_name: "Vase" }, { product_name: "Lamp" }, {}] })
    ).toBe("Vase + 2 more");
  });

  it("prefers the order number over the id", () => {
    expect(orderNumber({ order_number: "JP-1001", id: "abc" })).toBe("#JP-1001");
    expect(orderNumber({ id: "9f8e7d6c-1234" })).toBe("#9F8E7D6C");
  });
});
