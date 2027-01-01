import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The site runs on Vercel (vercel.json) and in Docker (nginx.conf). A page or
// a security header added to one must be added to the other.
const vercel = JSON.parse(readFileSync("vercel.json", "utf8"));
const nginx = readFileSync("nginx.conf", "utf8");

const LIVE_ONLY = [
  "https://api.jpsmarttechlabs.com ",
  "https://jp-smart-tech-labs-api.onrender.com "
];

describe("nginx.conf matches vercel.json", () => {
  it("opens the same pages", () => {
    for (const { source } of vercel.rewrites) {
      const names = source.match(/\(([^)]+)\)/)?.[1];
      expect(nginx).toContain(names ? `location ~ ^/(${names})` : `location = ${source} {`);
    }
  });

  it("sends the same security headers", () => {
    const { headers } = vercel.headers.find((rule) => rule.source === "/(.*)");
    for (const { key, value } of headers) {
      if (key === "Strict-Transport-Security") {
        expect(nginx).toContain(`https   "${value}";`);
      } else if (key === "Content-Security-Policy") {
        const own = LIVE_ONLY.reduce((text, host) => text.replace(host, ""), value)
          .replace("; upgrade-insecure-requests", "$csp_https");
        expect(nginx).toContain(`add_header ${key} "${own}" always;`);
      } else {
        expect(nginx).toContain(`add_header ${key} "${value.replaceAll('"', '\\"')}" always;`);
      }
    }
  });

  it("keeps files in the browser for the same time", () => {
    const rules = vercel.headers.filter((rule) =>
      rule.headers.some((h) => h.key === "Cache-Control"));
    expect(rules.length).toBeGreaterThan(0);
    for (const rule of rules) {
      expect(nginx).toContain(`"${rule.headers.find((h) => h.key === "Cache-Control").value}";`);
    }
  });
});
