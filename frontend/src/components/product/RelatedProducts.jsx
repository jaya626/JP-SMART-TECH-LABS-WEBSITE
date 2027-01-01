import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useProducts } from "../../queries/catalog";
import SmartImage from "../common/SmartImage";
import "./RelatedProducts.css";

const rupees = (paise) =>
  `₹${(Number(paise || 0) / 100).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

// "You may also like": other products from the same category.
export default function RelatedProducts({ productId, categoryId }) {
  // Cached per category, so other products in it open with this list ready.
  const { data } = useProducts({ categoryId, limit: 6 }, { enabled: Boolean(categoryId) });
  const items = useMemo(
    () =>
      (Array.isArray(data?.data) ? data.data : [])
        .filter((item) => item.id !== productId)
        .slice(0, 4),
    [data, productId]
  );

  if (items.length === 0) return null;

  return (
    <section className="related-products" aria-labelledby="related-title">
      <h2 id="related-title">You may also like</h2>
      <ul>
        {items.map((item) => {
          const image = (item.product_images || []).find((img) => img.image_url);
          const price = item.sale_price_paise ?? item.base_price_paise;
          return (
            <li key={item.id}>
              <Link to={`/product/${item.id}`}>
                <span className="related-thumb">
                  {image && <SmartImage src={image.image_url} sizes="120px" loading="lazy" />}
                </span>
                <span className="related-text">
                  <strong>{item.name}</strong>
                  <span>{rupees(price)}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
