const SITE_URL = "https://www.jpsmarttechlabs.com";

// Product details for search engines (schema.org), as shown on the page.
export const productSchema = (product, { pricePaise, stock = null }) => ({
  "@context": "https://schema.org",
  "@type": "Product",
  name: product.name,
  description: product.short_description || product.description || product.name,
  image: (product.images || []).map((image) => image.image_url),
  ...(product.sku ? { sku: product.sku } : {}),
  ...(product.category ? { category: product.category } : {}),
  brand: { "@type": "Brand", name: "JP Smart Tech Labs" },
  offers: {
    "@type": "Offer",
    url: `${SITE_URL}/product/${product.id}`,
    priceCurrency: "INR",
    price: (Number(pricePaise || 0) / 100).toFixed(2),
    itemCondition: "https://schema.org/NewCondition",
    availability: `https://schema.org/${stock === 0 ? "OutOfStock" : "InStock"}`,
    seller: { "@type": "Organization", name: "JP Smart Tech Labs" },
  },
});
