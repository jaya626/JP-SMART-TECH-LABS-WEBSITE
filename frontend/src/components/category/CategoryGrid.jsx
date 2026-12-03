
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

  return (
    <section className="category-section" id="categories">
      <div className="category-section-container">

        {/* Section Heading */}
        <div className="category-section-heading">
          <div className="category-heading-content">
            <span className="category-eyebrow">
              EXPLORE OUR COLLECTION
            </span>

            <h2>
              Explore Our <span>Categories</span>
            </h2>

            <p>
              Discover our carefully curated product collections,
              designed to meet your technical and industrial needs.
            </p>
          </div>

          <div className="category-heading-actions">
            <span className="category-total">
              {String(categories.length).padStart(2, "0")} CATEGORIES
            </span>

            {canScrollLeft && (
              <button
                className="category-scroll-btn"
                type="button"
                onClick={() => scrollCategories(-1)}
                aria-label="Scroll categories left"
              >
                ←
              </button>
            )}

            {canScrollRight && (
              <button
                className="category-scroll-btn"
                type="button"
                onClick={() => scrollCategories(1)}
                aria-label="Scroll categories right"
              >
                →
              </button>
            )}
          </div>
        </div>

        {/* Loading State */}
        {loading && (
          <div className="category-grid">
            <p>Loading categories...</p>
          </div>
        )}

        {/* Error State */}
        {!loading && error && (
          <div className="category-grid">
            <p role="alert">{error}</p>
          </div>
        )}

        {/* Empty State */}
        {!loading && !error && categories.length === 0 && (
          <div className="category-grid">
            <p>No categories are available at the moment.</p>
          </div>
        )}

        {/* Category Cards */}
        {!loading && !error && categories.length > 0 && (
          <div className="category-scroll-wrapper">
            <div className="category-grid" ref={scrollRef}>
              {categories.map((category) => (
                <article
                  className="category-card"
                  key={category.id}
                >
                  {/* Category Image */}
                  <Link
                    to={`/shop?category=${encodeURIComponent(
                      category.slug
                    )}`}
                    className="category-card-image"
                    aria-label={`Explore ${category.name}`}
                  >
                    {category.image_url ? (
                      <img
                        src={category.image_url}
                        alt={category.name}
                        loading="lazy"
                      />
                    ) : (
                      <div
                        className="category-image-placeholder"
                        role="img"
                        aria-label={`${category.name} image unavailable`}
                      >
                        <span>3D PRINTING</span>
                      </div>
                    )}
                  </Link>

                  {/* Category Details */}
                  <div className="category-card-content">
                    <h3>{category.name}</h3>

                    <p>
                      {category.description ||
                        "Explore our products and custom solutions in this category."}
                    </p>

                    <Link
                      to={`/shop?category=${encodeURIComponent(
                        category.slug
                      )}`}
                      className="category-card-link"
                    >
                      Explore Category
                      <span>↗</span>
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          </div>
        )}

      </div>
    </section>
  );
}

export default CategoryGrid;
