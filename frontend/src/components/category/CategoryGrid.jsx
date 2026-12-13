
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { getCategories } from "../../services/categoryService";
import "./CategoryGrid.css";

function CategoryGrid() {
  const scrollRef = useRef(null);

  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  // Category images that failed to load show the placeholder instead.
  const [brokenImages, setBrokenImages] = useState(() => new Set());
  const markBroken = (id) =>
    setBrokenImages((current) => new Set(current).add(id));

  // Fetch categories from backend
  useEffect(() => {
    let isMounted = true;

    const fetchCategories = async () => {
      try {
        setLoading(true);
        setError("");

        const response = await getCategories();

        if (isMounted) {
          setCategories(
            Array.isArray(response?.data) ? response.data : []
          );
        }
      } catch (err) {
        console.error("Failed to fetch categories:", err);

        if (isMounted) {
          setError(
            err.message || "Unable to load categories. Please try again."
          );
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    fetchCategories();

    return () => {
      isMounted = false;
    };
  }, []);

  // Update horizontal scroll arrows
  const updateArrows = () => {
    const container = scrollRef.current;
    if (!container) return;

    const hasOverflow =
      container.scrollWidth > container.clientWidth + 2;

    setCanScrollLeft(
      hasOverflow && container.scrollLeft > 2
    );

    setCanScrollRight(
      hasOverflow &&
        container.scrollLeft + container.clientWidth <
          container.scrollWidth - 2
    );
  };

  useEffect(() => {
    const container = scrollRef.current;
    if (!container || loading || categories.length === 0) return;

    updateArrows();

    container.addEventListener("scroll", updateArrows, {
      passive: true,
    });

    const resizeObserver = new ResizeObserver(updateArrows);
    resizeObserver.observe(container);

    window.addEventListener("resize", updateArrows);

    return () => {
      container.removeEventListener("scroll", updateArrows);
      resizeObserver.disconnect();
      window.removeEventListener("resize", updateArrows);
    };
  }, [loading, categories]);

  // Scroll category cards
  const scrollCategories = (direction) => {
    const container = scrollRef.current;
    if (!container) return;

    const card = container.querySelector(".category-card");

    const gap =
      parseFloat(
        window.getComputedStyle(container).columnGap
      ) || 20;

    const cardWidth = card
      ? card.getBoundingClientRect().width
      : 300;

    container.scrollBy({
      left: direction * (cardWidth + gap),
      behavior: "smooth",
    });
  };

  const shopLink = (slug) => `/shop?category=${encodeURIComponent(slug)}`;

  return (
    <section className="category-section" id="categories" aria-labelledby="category-title">
      <div className="category-section-container">
        <div className="category-section-heading">
          <div className="category-heading-content">
            <h2 id="category-title">Shop our categories</h2>
            <p>Ready-made prints and parts, made to order in our workshop.</p>
          </div>

          <div className="category-heading-actions">
            {canScrollLeft && (
              <button
                className="category-scroll-btn"
                type="button"
                onClick={() => scrollCategories(-1)}
                aria-label="Scroll categories left"
              >
                ‹
              </button>
            )}

            {canScrollRight && (
              <button
                className="category-scroll-btn"
                type="button"
                onClick={() => scrollCategories(1)}
                aria-label="Scroll categories right"
              >
                ›
              </button>
            )}

            <Link to="/shop" className="category-all-link">
              View all categories <span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>

        {loading && (
          <div className="category-grid" aria-busy="true">
            {[0, 1, 2].map((key) => (
              <div className="category-card category-card-skeleton" key={key} aria-hidden="true" />
            ))}
          </div>
        )}

        {!loading && error && (
          <div className="category-message" role="alert">
            <p>Categories could not be loaded. Refresh the page, or browse every product in the shop.</p>
            <Link to="/shop">Open the shop</Link>
          </div>
        )}

        {!loading && !error && (
          <div className="category-scroll-wrapper">
            <div
              className={`category-grid ${categories.length <= 5 ? "category-grid-fill" : ""}`}
              style={{ "--category-count": categories.length }}
              ref={scrollRef}
            >
              {categories.map((category) => (
                <Link
                  to={shopLink(category.slug)}
                  className="category-card"
                  key={category.id}
                >
                  <span className="category-card-image">
                    {category.image_url && !brokenImages.has(category.id) ? (
                      <img
                        src={category.image_url}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        onError={() => markBroken(category.id)}
                      />
                    ) : (
                      <span className="category-image-placeholder" aria-hidden="true" />
                    )}
                  </span>

                  <span className="category-card-content">
                    <span className="category-card-name">{category.name}</span>
                    {category.description && (
                      <span className="category-card-description">{category.description}</span>
                    )}
                  </span>
                  <span className="category-card-arrow" aria-hidden="true">→</span>
                </Link>
              ))}


            </div>
          </div>
        )}
      </div>
    </section>
  );
}

export default CategoryGrid;
