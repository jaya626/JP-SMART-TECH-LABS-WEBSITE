import { afterEach, describe, expect, it, vi } from "vitest";

import { isOversize } from "../components/customization/printArea";
import api, { getHomePathForRole, usesSellerPortal } from "../services/api";
import { cleanSearch, getProducts } from "../services/productService";
import { safeCell } from "../utils/csv";
import { isValidPhone } from "../utils/phone";
import { productSchema } from "../utils/productSchema";
import { lineLimit, stockMessage, stockOf } from "../utils/stock";
import { isTotalTooLarge } from "../utils/uploadLimits";

afterEach(() => vi.restoreAllMocks());

describe("spreadsheet downloads", () => {
  it("shows formulas as text and leaves numbers alone", () => {
    expect(safeCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(safeCell("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(safeCell("-1+cmd")).toBe("'-1+cmd");
    expect(safeCell("+919876543210")).toBe("'+919876543210");
    expect(safeCell(-120.5)).toBe("-120.5");
    expect(safeCell("Asha")).toBe("Asha");
    expect(safeCell(null)).toBe("");
  });
});

describe("phone numbers", () => {
  it("accepts Indian mobile numbers only", () => {
    ["9876543210", "+91 98765-43210", "(98765) 43210"].forEach((n) => expect(isValidPhone(n)).toBe(true));
    ["1234567890", "+14155552671", "98765", ""].forEach((n) => expect(isValidPhone(n)).toBe(false));
  });
});

describe("stock limits", () => {
  it("treats no stock figure as made to order", () => {
    expect(stockOf(null)).toBeNull();
    expect(stockOf(undefined)).toBeNull();
    expect(lineLimit(null, 5)).toBe(99);
    expect(stockMessage(null)).toBe("");
  });

  it("shares stock between the lines of one product", () => {
    expect(lineLimit(5, 2)).toBe(3);
    expect(lineLimit(2, 4)).toBe(0);
    expect(lineLimit(500)).toBe(99);
    expect(stockMessage(3)).toBe("Only 3 left in stock");
    expect(stockMessage(0)).toBe("Out of stock");
  });
});

describe("large models and uploads", () => {
  it("spots models larger than the printer", () => {
    expect(isOversize({ x: 256, y: 10, z: 10 })).toBe(false);
    expect(isOversize({ x: 10, y: 10, z: 300 })).toBe(true);
  });

  it("limits the total size of one request", () => {
    const file = { size: 20 * 1024 * 1024 };
    expect(isTotalTooLarge([file, file])).toBe(false);
    expect(isTotalTooLarge([file, file, file])).toBe(true);
  });
});

describe("admin accounts", () => {
  it("use the seller portal", () => {
    expect(usesSellerPortal("admin")).toBe(true);
    expect(usesSellerPortal("customer")).toBe(false);
    expect(getHomePathForRole("admin")).toBe("/seller/dashboard");
  });
});

describe("product search", () => {
  it("removes punctuation but keeps names", () => {
    expect(cleanSearch("' OR 1=1 --")).toBe("OR 1 1");
    expect(cleanSearch("  M3 x 1.5  கீசெயின் ")).toBe("M3 x 1.5 கீசெயின்");
  });

  it("finds nothing for punctuation alone, without asking the server", async () => {
    const get = vi.spyOn(api, "get");
    expect((await getProducts({ search: "';" })).data).toEqual([]);
    expect(get).not.toHaveBeenCalled();
  });

  it("shows no results when only the search is refused", async () => {
    vi.spyOn(api, "get").mockImplementation(async (url, { params }) => {
      if (params.search) throw { message: "Unable to connect" };
      return { data: { data: [{}] } };
    });
    expect((await getProducts({ search: "union select" })).pagination.total).toBe(0);
  });

  it("still reports a server that is really down", async () => {
    vi.spyOn(api, "get").mockRejectedValue({ message: "Unable to connect" });
    await expect(getProducts({ search: "lamp" })).rejects.toMatchObject({ message: "Unable to connect" });
  });
});

describe("product details for search engines", () => {
  it("states price in rupees and stock", () => {
    const product = { id: "p1", name: "Lamp", images: [{ image_url: "https://x/y.jpg" }], category: "Lighting" };
    expect(productSchema(product, { pricePaise: 49900 }).offers).toMatchObject({
      price: "499.00",
      priceCurrency: "INR",
      availability: "https://schema.org/InStock",
    });
    expect(productSchema(product, { pricePaise: 1, stock: 0 }).offers.availability).toContain("OutOfStock");
  });
});
