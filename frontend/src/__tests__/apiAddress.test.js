import { describe, expect, it } from "vitest";
import { resolveApiBaseUrl } from "../services/api";

const OTHER = "https://jp-smart-tech-labs-api.onrender.com/api/v1";

describe("API address", () => {
  it("always uses the api subdomain on the live site, so login cookies are accepted", () => {
    for (const host of ["www.jpsmarttechlabs.com", "jpsmarttechlabs.com"]) {
      expect(resolveApiBaseUrl(host, OTHER)).toBe("https://api.jpsmarttechlabs.com/api/v1");
    }
  });

  it("uses the configured address everywhere else", () => {
    expect(resolveApiBaseUrl("localhost", "")).toBe("http://localhost:5000/api/v1");
    expect(resolveApiBaseUrl("preview.vercel.app", `${OTHER}/`)).toBe(OTHER);
    expect(resolveApiBaseUrl("evil-jpsmarttechlabs.com", OTHER)).toBe(OTHER);
  });
});
