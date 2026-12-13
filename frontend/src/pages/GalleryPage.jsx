import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Loader2, RefreshCw } from "lucide-react";

import Navbar from "../components/layout/Navbar";
import Footer from "../components/layout/Footer";
import GalleryGrid from "../components/gallery/GalleryGrid";
import GalleryLightbox from "../components/gallery/GalleryLightbox";
import { getProducts } from "../services/productService";
import { getApiErrorMessage } from "../services/api";

import ContactClose from "../components/home/ContactClose";

import "../styles/pages.css";
import "../styles/gallery.css";

// Photos of our printed work, taken from the products in the shop:
// every image of every active product, so new uploads appear here too.
const toGalleryItems = (products) =>
  products.flatMap((product) =>
    (product.product_images || [])
      .filter((image) => image.image_url)
      .map((image) => ({
        id: image.id,
        src: image.image_url,
        alt: image.alt_text || product.name,
        title: product.name,
        caption: product.categories?.name || "",
        link: `/product/${product.id}`,
      }))
  );

export default function GalleryPage() {
  const [items, setItems] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [openIndex, setOpenIndex] = useState(null);

  const load = useCallback(async () => {
    setIsLoading(true);
    setError("");

    try {
      const response = await getProducts({ limit: 100 });
      setItems(toGalleryItems(Array.isArray(response?.data) ? response.data : []));
    } catch (loadError) {
      setError(getApiErrorMessage(loadError, "Unable to load the gallery."));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    document.title = "Gallery | JP SMART TECH LABS";
    load();
  }, [load]);

  const close = useCallback(() => setOpenIndex(null), []);

  // Category filter chips, built from the photos themselves.
  const [filter, setFilter] = useState("");
  const categoryNames = useMemo(
    () => [...new Set(items.map((item) => item.caption).filter(Boolean))],
    [items],
  );
  const shown = useMemo(
    () => (filter ? items.filter((item) => item.caption === filter) : items),
    [items, filter],
  );
  const pick = (name) => {
    setFilter(name);
    setOpenIndex(null);
  };

  return (
    <>
      <Navbar />

      <main className="gallery-page">
        <section className="gallery-hero page-band jp-grid-band">
          <div className="gallery-hero-inner">
            <nav className="page-breadcrumb" aria-label="Breadcrumb">
              <Link to="/">Home</Link> <span aria-hidden="true">/</span> <span>Gallery</span>
            </nav>
            <h1>Our work and print gallery</h1>
            <p>
              Real parts and ready-made products printed in our Coimbatore workshop. Select
              any photo to see it larger and open the product to order one.
            </p>
            <ul className="page-facts">
              <li>100% in-house printed</li>
              <li>{items.length} photos</li>
              <li>PLA, PETG, ABS, TPU</li>
            </ul>
          </div>
        </section>

        {categoryNames.length > 1 && (
          <div className="gallery-filters">
            <div className="shop-chips" role="group" aria-label="Filter by category">
              <button type="button" className={!filter ? "active" : ""} aria-pressed={!filter} onClick={() => pick("")}>
                All projects
              </button>
              {categoryNames.map((name) => (
                <button
                  type="button"
                  key={name}
                  className={filter === name ? "active" : ""}
                  aria-pressed={filter === name}
                  onClick={() => pick(name)}
                >
                  {name}
                </button>
              ))}
            </div>
            <span className="shop-count">Showing {shown.length} photos</span>
          </div>
        )}

        <section className="gallery-body">
          {isLoading ? (
            <div className="gallery-state">
              <Loader2 size={28} className="gallery-spin" />
              <p>Loading photos…</p>
            </div>
          ) : error ? (
            <div className="gallery-state">
              <p>{error}</p>
              <button type="button" onClick={load}>
                <RefreshCw size={15} /> Try again
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="gallery-state">
              <p>No photos yet. Check back soon.</p>
              <Link to="/shop">Browse the shop</Link>
            </div>
          ) : (
            <GalleryGrid items={shown} onOpen={setOpenIndex} />
          )}
        </section>

      </main>

      <ContactClose />

      <GalleryLightbox items={shown} index={openIndex} onClose={close} onChange={setOpenIndex} />

      <Footer />
    </>
  );
}
