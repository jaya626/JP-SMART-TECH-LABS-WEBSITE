import { describe, expect, test } from "vitest";
import { getPostLoginPath, getSafeRedirectPath, isSellerPath } from "../utils/postLogin";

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

  test.each(["//evil.com", "/\\evil.com", "https://evil.com", "/login", "/register?x=1", "/auth/callback", null, {}])(
    "never returns to %j", (from) => {
      expect(getSafeRedirectPath(from)).toBeNull();
    }
  );

  test("opens the seller tab only for seller pages", () => {
    expect(isSellerPath({ pathname: "/seller" })).toBe(true);
    expect(isSellerPath({ pathname: "/sellers-guide" })).toBe(false);
  });
});
