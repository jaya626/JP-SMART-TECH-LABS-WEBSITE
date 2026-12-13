import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getProducts } from "../../services/productService";
import "./RelatedProducts.css";

const rupees = (paise) =>
  `₹${(Number(paise || 0) / 100).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

// "You may also like": other products from the same category.
export default function RelatedProducts({ productId, categoryId }) {
  const [items, setItems] = useState([]);

  useEffect(() => {
    if (!categoryId) return undefined;
    let active = true;
    getProducts({ categoryId, limit: 6 })
      .then((response) => {
        if (!active) return;
        const list = Array.isArray(response?.data) ? response.data : [];
        setItems(list.filter((item) => item.id !== productId).slice(0, 4));
      })
      .catch(() => active && setItems([]));
    return () => {
      active = false;
    };
  }, [productId, categoryId]);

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
                  {image && <img src={image.image_url} alt="" loading="lazy" decoding="async" />}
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
