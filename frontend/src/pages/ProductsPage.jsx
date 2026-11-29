
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";

import Navbar from "../components/layout/Navbar";
import Footer from "../components/layout/Footer";

import { products, categories } from "../utils/products";
import useCartStore from "../store/cartStore";

import "../styles/products.css";

const PRODUCTS_PER_PAGE = 10;

/* =========================================
   ICONS
========================================= */

function HeartIcon({ filled = false }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z"
        fill={filled ? "currentColor" : "none"}
      />
    </svg>
  );
}

function CartIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 3h2l2.2 12.2a2 2 0 0 0 2 1.6h8.9a2 2 0 0 0 2-1.6L22 7H6" />
      <circle cx="10" cy="21" r="1" />
      <circle cx="18" cy="21" r="1" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <path d="m16 16 4 4" />
    </svg>
  );
}

/* =========================================
   PRODUCTS PAGE
========================================= */

export default function ProductsPage() {

  /* ---------------------------------------
     FILTER STATES
  --------------------------------------- */

  const [category, setCategory] = useState("All");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("default");
  const [currentPage, setCurrentPage] = useState(1);

  const [wishlist, setWishlist] = useState([]);

  /* ---------------------------------------
     SHARED CART STORE
  --------------------------------------- */

  const addToCart = useCartStore(
    (state) => state.addToCart
  );

  const cart = useCartStore(
    (state) => state.items
  );

  /* ---------------------------------------
     WISHLIST
  --------------------------------------- */

  const toggleWishlist = (productId) => {
    setWishlist((previous) =>
      previous.includes(productId)
        ? previous.filter((id) => id !== productId)
        : [...previous, productId]
    );
  };

  /* ---------------------------------------
     ADD TO CART
  --------------------------------------- */

  const handleAddToCart = (product) => {
    if (product.stock <= 0) return;

    addToCart(product);
  };

  /* ---------------------------------------
     FILTER AND SORT PRODUCTS
  --------------------------------------- */

  const filteredProducts = useMemo(() => {

    let result = [...products];

    // Category filter
    if (category !== "All") {
      result = result.filter(
        (product) => product.category === category
      );
    }

    // Search filter
    if (search.trim()) {
      result = result.filter((product) =>
        product.name
          .toLowerCase()
          .includes(search.trim().toLowerCase())
      );
    }

    // Sorting
    if (sort === "price-low") {
      result.sort((a, b) => a.price - b.price);

    } else if (sort === "price-high") {
      result.sort((a, b) => b.price - a.price);

    } else if (sort === "name") {
      result.sort((a, b) =>
        a.name.localeCompare(b.name)
      );
    }

    return result;

  }, [category, search, sort]);

  /* ---------------------------------------
     PAGINATION
  --------------------------------------- */

  const totalPages = Math.ceil(
    filteredProducts.length / PRODUCTS_PER_PAGE
  );

  const startIndex =
    (currentPage - 1) * PRODUCTS_PER_PAGE;

  const currentProducts = filteredProducts.slice(
    startIndex,
    startIndex + PRODUCTS_PER_PAGE
  );

  /* ---------------------------------------
     CART QUANTITY
  --------------------------------------- */

  const getCartItem = (productId) => {
    return cart.find(
      (item) => item.id === productId
    );
  };

  /* ---------------------------------------
     CLEAR FILTERS
  --------------------------------------- */

  const clearFilters = () => {
    setCategory("All");
    setSearch("");
    setSort("default");
    setCurrentPage(1);
  };

  /* =======================================
     RENDER
  ======================================= */

  return (
    <>
      <Navbar />

      <main className="shop-page">

        <div className="shop-container">

          {/* =================================
              SHOP TOOLBAR
          ================================= */}

          <section className="shop-toolbar">

            <div className="shop-toolbar-title">

              <h2>
                JP SMART TECH <span>LAB STORE</span>
              </h2>

              <p>
                Explore our products
              </p>

            </div>

            <div className="shop-toolbar-right">

              {/* SEARCH */}

              <div className="shop-search">

                <SearchIcon />

                <input
                  type="search"
                  placeholder="Search products..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setCurrentPage(1);
                  }}
                />

              </div>

              {/* CATEGORY */}

              <div className="shop-category">

                <label htmlFor="category-filter">
                  Category
                </label>

                <select
                  id="category-filter"
                  value={category}
                  onChange={(e) => {
                    setCategory(e.target.value);
                    setCurrentPage(1);
                  }}
                >

                  {categories.map((item) => (

                    <option
                      key={item}
                      value={item}
                    >
                      {item === "All"
                        ? "All Categories"
                        : item}
                    </option>

                  ))}

                </select>

              </div>

              {/* SORT */}

              <div className="shop-sort">

                <label htmlFor="sort-products">
                  Sort By
                </label>

                <select
                  id="sort-products"
                  value={sort}
                  onChange={(e) => {
                    setSort(e.target.value);
                    setCurrentPage(1);
                  }}
                >

                  <option value="default">
                    Default
                  </option>

                  <option value="price-low">
                    Price: Low to High
                  </option>

                  <option value="price-high">
                    Price: High to Low
                  </option>

                  <option value="name">
                    Name: A to Z
                  </option>

                </select>

              </div>

            </div>

          </section>

          {/* =================================
              PRODUCTS GRID
          ================================= */}

          {currentProducts.length > 0 ? (

            <section className="products-grid">

              {currentProducts.map((product) => {

                const isWishlisted =
                  wishlist.includes(product.id);

                const cartItem =
                  getCartItem(product.id);

                return (

                  <article
                    className="product-card"
                    key={product.id}
                  >

                    {/* PRODUCT IMAGE */}

                    <div className="product-image">

                      <Link
                        to={`/product/${product.id}`}
                        className="product-image-link"
                        aria-label={`View ${product.name}`}
                      >

                        {product.image ? (
                          <img
                            src={product.image}
                            alt={product.name}
                          />
                        ) : (
                          <span className="product-image-symbol">
                            {String(product.id).padStart(2, "0")}
                          </span>
                        )}

                      </Link>

                      {/* STOCK STATUS */}

                      <span
                        className={`product-stock ${
                          product.stock <= 0
                            ? "out-of-stock"
                            : ""
                        }`}
                      >
                        {product.stock > 0
                          ? "In Stock"
                          : "Out of Stock"}
                      </span>

                      {/* WISHLIST */}

                      <button
                        type="button"
                        className={`product-wishlist ${
                          isWishlisted ? "active" : ""
                        }`}
                        onClick={() =>
                          toggleWishlist(product.id)
                        }
                        aria-label={
                          isWishlisted
                            ? "Remove from wishlist"
                            : "Add to wishlist"
                        }
                        aria-pressed={isWishlisted}
                      >
                        <HeartIcon
                          filled={isWishlisted}
                        />
                      </button>

                    </div>

                    {/* PRODUCT DETAILS */}

                    <div className="product-details">

                      <span className="product-category">
                        {product.category}
                      </span>

                      <Link
                        to={`/product/${product.id}`}
                        className="product-title-link"
                      >
                        <h3>{product.name}</h3>
                      </Link>

                      {/* PRICE */}

                      <div className="product-card-bottom">

                        <span className="product-price">
                          ₹{product.price.toLocaleString("en-IN")}
                        </span>

                        {cartItem && (
                          <span className="cart-quantity">
                            Qty: {cartItem.quantity}
                          </span>
                        )}

                      </div>

                      {/* ADD TO CART */}

                      <button
                        type="button"
                        className={`add-cart-btn ${
                          cartItem ? "added" : ""
                        }`}
                        disabled={product.stock <= 0}
                        onClick={() =>
                          handleAddToCart(product)
                        }
                      >

                        <CartIcon />

                        <span>
                          {product.stock <= 0
                            ? "Out of Stock"
                            : cartItem
                              ? "Add Another"
                              : "Add to Cart"}
                        </span>

                      </button>

                    </div>

                  </article>

                );

              })}

            </section>

          ) : (

            /* =================================
               NO PRODUCTS FOUND
            ================================= */

            <div className="shop-empty">

              <SearchIcon />

              <h3>No products found</h3>

              <p>
                Try changing your search or category filters.
              </p>

              <button
                type="button"
                onClick={clearFilters}
              >
                Clear Filters
              </button>

            </div>

          )}

          {/* =================================
              PAGINATION
          ================================= */}

          {totalPages > 1 && (

            <nav
              className="shop-pagination"
              aria-label="Product pagination"
            >

              {/* PREVIOUS */}

              <button
                type="button"
                disabled={currentPage === 1}
                onClick={() =>
                  setCurrentPage((page) => page - 1)
                }
                aria-label="Previous page"
              >
                ‹
              </button>

              {/* PAGE NUMBERS */}

              {Array.from(
                { length: totalPages },
                (_, index) => index + 1
              ).map((page) => (

                <button
                  type="button"
                  key={page}
                  className={
                    currentPage === page
                      ? "active"
                      : ""
                  }
                  onClick={() =>
                    setCurrentPage(page)
                  }
                >
                  {page}
                </button>

              ))}

              {/* NEXT */}

              <button
                type="button"
                disabled={currentPage === totalPages}
                onClick={() =>
                  setCurrentPage((page) => page + 1)
                }
                aria-label="Next page"
              >
                ›
              </button>

            </nav>

          )}

        </div>

      </main>

      <Footer />
    </>
  );
}
