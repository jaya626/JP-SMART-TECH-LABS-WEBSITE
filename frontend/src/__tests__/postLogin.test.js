import { describe, expect, test } from "vitest";
import { getPostLoginPath, getSafeRedirectPath, isSellerPath, needsPhone } from "../utils/postLogin";

describe("page opened after logging in", () => {
  test.each([
    ["customer", { pathname: "/wishlist" }, "/wishlist"],
    ["customer", { pathname: "/cart" }, "/cart"],
    ["customer", { pathname: "/shop", search: "?q=lamp" }, "/shop?q=lamp"],
    ["customer", "/product/1", "/product/1"],
    ["customer", undefined, "/customer-account"],
    ["customer", { pathname: "/seller/orders" }, "/customer-account"],
    ["seller", { pathname: "/shop" }, "/shop"],
    ["seller", { pathname: "/seller/orders" }, "/seller/orders"],
    ["seller", undefined, "/seller/dashboard"],
    ["admin", { pathname: "/wishlist" }, "/seller/dashboard"],
  ])("%s from %j opens %s", (role, from, expected) => {
    expect(getPostLoginPath(from, role)).toBe(expected);
  });

  test.each(["//evil.com", "/\\evil.com", "https://evil.com", "/login", "/register?x=1", "/auth/callback", "/add-phone", null, {}])(
    "never returns to %j", (from) => {
      expect(getSafeRedirectPath(from)).toBeNull();
    }
  );

  test.each([
    [{ role: "customer", phone: null }, true],
    [{ role: "customer", phone: "+919876543210" }, false],
    [{ role: "seller", phone: null }, false],
    [undefined, false],
  ])("asks %j for a phone number: %s", (profile, expected) => {
    expect(needsPhone(profile)).toBe(expected);
  });

  test("opens the seller tab only for seller pages", () => {
    expect(isSellerPath({ pathname: "/seller" })).toBe(true);
    expect(isSellerPath({ pathname: "/sellers-guide" })).toBe(false);
  });
});
