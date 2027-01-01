// Builds sitemap.xml at build time: the public pages, the service pages and
// every active product, read from the public products API.
//
// If the API cannot be reached, the sitemap still lists the fixed pages and
// the build goes on, so a slow or sleeping API never breaks a deploy.

export const SITE_URL = "https://www.jpsmarttechlabs.com";

// Public pages only. Private pages (cart, checkout, account, seller, auth)
// are left out on purpose and are also blocked in robots.txt.
export const STATIC_PATHS = [
  "/",
  "/shop",
  "/customize",
  "/bulk-order",
  "/bulk-order/custom",
  "/services",
  "/materials",
  "/gallery",
  "/quote",
  "/about",
  "/contact",
  "/privacy-policy",
  "/terms-and-conditions"
];

// Must match the keys of serviceDetails in src/pages/ServiceDetailPage.jsx
// (a test checks this).
export const SERVICE_SLUGS = [
  "3d-model-printing",
  "3d-printed-products",
  "engineering-prototyping"
];

const escapeXml = (value) =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

export const buildSitemapXml = (paths) => {
  const urls = paths
    .map((p) => `  <url><loc>${escapeXml(SITE_URL + p)}</loc></url>`)
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;
};

// Reads every active product id, 100 at a time.
export const fetchProductIds = async (apiBaseUrl, { timeoutMs = 60000 } = {}) => {
  const ids = [];
  let page = 1;
  let totalPages = 1;

  do {
    const res = await fetch(`${apiBaseUrl}/products?limit=100&page=${page}`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(timeoutMs)
    });

    if (!res.ok) throw new Error(`products API answered ${res.status}`);

    const body = await res.json();
    for (const product of body.data || []) {
      if (product?.id) ids.push(product.id);
    }
    totalPages = body.pagination?.totalPages || 1;
    page += 1;
  } while (page <= totalPages);

  return ids;
};

export const generateSitemap = async (apiBaseUrl, log = console) => {
  const paths = [
    ...STATIC_PATHS,
    ...SERVICE_SLUGS.map((slug) => `/services/${slug}`)
  ];

  const base = (apiBaseUrl || "").replace(/\/$/, "");

  if (!base || /localhost|127\.0\.0\.1/.test(base)) {
    log.warn("[sitemap] no public API URL set: products left out");
  } else {
    try {
      const ids = await fetchProductIds(base);
      paths.push(...ids.map((id) => `/product/${encodeURIComponent(id)}`));
      log.info(`[sitemap] added ${ids.length} products`);
    } catch (error) {
      log.warn(`[sitemap] products left out: ${error.message}`);
    }
  }

  return buildSitemapXml(paths);
};
