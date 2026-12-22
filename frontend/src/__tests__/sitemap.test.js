import { describe, it, expect, vi, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  SERVICE_SLUGS,
  buildSitemapXml,
  generateSitemap
} from "../../sitemap.js";

const quiet = { info: () => {}, warn: () => {} };

afterEach(() => vi.unstubAllGlobals());

describe("sitemap", () => {
  it("lists the same service slugs as the service detail page", () => {
    const source = readFileSync(
      path.resolve(__dirname, "../pages/ServiceDetailPage.jsx"),
      "utf8"
    );
    const block = source.slice(source.indexOf("const serviceDetails"));
    const keys = [...block.matchAll(/^ {2}"([a-z0-9-]+)": \{/gm)].map((m) => m[1]);
    expect(keys.sort()).toEqual([...SERVICE_SLUGS].sort());
  });

  it("escapes XML characters in URLs", () => {
    expect(buildSitemapXml(["/a?x=1&y=2"])).toContain("/a?x=1&amp;y=2</loc>");
  });

  it("adds every product across pages", async () => {
    const fetchMock = vi.fn(async (url) => {
      const page = Number(new URL(url).searchParams.get("page"));
      return {
        ok: true,
        json: async () => ({
          data: [{ id: `p${page}` }],
          pagination: { totalPages: 2 }
        })
      };
    });
    vi.stubGlobal("fetch", fetchMock);

    const xml = await generateSitemap("https://api.example.com/api/v1/", quiet);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(xml).toContain("https://www.jpsmarttechlabs.com/product/p1</loc>");
    expect(xml).toContain("https://www.jpsmarttechlabs.com/product/p2</loc>");
    expect(xml).toContain("https://www.jpsmarttechlabs.com/services/3d-model-printing</loc>");
  });

  it("still builds the fixed pages when the API fails", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 503 })));

    const xml = await generateSitemap("https://api.example.com/api/v1", quiet);

    expect(xml).toContain("https://www.jpsmarttechlabs.com/shop</loc>");
    expect(xml).not.toContain("/product/");
  });

  it("skips products for a localhost API", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await generateSitemap("http://localhost:5000/api/v1", quiet);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
