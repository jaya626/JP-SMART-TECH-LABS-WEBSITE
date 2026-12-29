import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { getPageMeta, SEO_PAGES } from "../components/common/RouteMeta";

describe("page titles and descriptions", () => {
  it("uses the search title exactly as written", () => {
    expect(getPageMeta("/materials").title).toBe(
      "3D Printing Materials: PLA, PETG, ABS, TPU, Nylon & Resin"
    );
  });

  it("does not give a main page's listing to the pages below it", () => {
    expect(getPageMeta("/services/prototyping").title).toBe("Our Services | JP Smart Tech Labs");
  });

  it("still adds the site name on other pages", () => {
    expect(getPageMeta("/cart").title).toBe("Your Cart | JP Smart Tech Labs");
    expect(getPageMeta("/nowhere").title).toBe("JP Smart Tech Labs");
  });

  it("keeps index.html the same as the home page", () => {
    const html = readFileSync(new URL("../../index.html", import.meta.url), "utf8").replaceAll("&amp;", "&");
    expect(html).toContain(`<title>${SEO_PAGES["/"].title}</title>`);
    expect(html).toContain(`content="${SEO_PAGES["/"].description}"`);
  });
});
