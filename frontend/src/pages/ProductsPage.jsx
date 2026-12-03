import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";

import Navbar from "../components/layout/Navbar";
import Footer from "../components/layout/Footer";

import { getProducts } from "../services/productService";
import { getCategories } from "../services/categoryService";
import { getAuthSession } from "../services/api";
import { getCart, addCartItem } from "../services/cartService";
import {
  getWishlist,
  addWishlistItem,
  removeWishlistItem,
} from "../services/wishlistService";

import "../styles/products.css";

const PRODUCTS_PER_PAGE = 10;
const API_PAGE_SIZE = 12;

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
   API RESPONSE HELPERS
========================================= */

const extractArray = (response) => {
  if (Array.isArray(response)) return response;
  if (Array.isArray(response?.data)) return response.data;
  return [];
};

const getProductImage = (product) => {
  const images = product.product_images || [];

  const primaryImage =
    images.find((image) => image.is_primary) || images[0];

  return (
    primaryImage?.public_url ||
    primaryImage?.image_url ||
    primaryImage?.url ||
    product.image_url ||
    null
  );
};

const normalizeProduct = (product) => {
  const pricePaise =
    product.sale_price_paise ??
    product.base_price_paise ??
    0;

  return {
    ...product,
    id: product.id,
    name: product.name,
    category: product.categories?.name || "Uncategorized",
    price: Number(pricePaise) / 100,
    image: getProductImage(product),
    stock: null,
  };
};

/* =========================================
   PRODUCTS PAGE
========================================= */

export default function ProductsPage() {
  const [category, setCategory] = useState("All");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("default");
  const [currentPage, setCurrentPage] = useState(1);

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState(["All"]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const navigate = useNavigate();
  const location = useLocation();

  const session = getAuthSession();

  const isCustomer = Boolean(
    session?.access_token &&
    session?.profile?.role === "customer"
  );

  const [cart, setCart] = useState([]);
  const [wishlist, setWishlist] = useState([]);
  const [actionNotice, setActionNotice] = useState("");

  /* =========================================
     LOAD CUSTOMER CART AND WISHLIST
  ========================================= */

  useEffect(() => {
    if (!isCustomer) {
      setCart([]);
      setWishlist([]);
      return;
    }

    let isMounted = true;

    const loadCustomerShoppingData = async () => {
      try {
        const [cartData, wishlistData] = await Promise.all([
          getCart(),
          getWishlist(),
        ]);

        if (!isMounted) return;

        setCart(
          Array.isArray(cartData?.items)
            ? cartData.items
            : []
        );

        setWishlist(
          Array.isArray(wishlistData?.items)
            ? wishlistData.items.map((item) => item.product_id)
            : []
        );
      } catch (err) {
        console.error("Customer shopping data error:", err);
      }
    };

    loadCustomerShoppingData();

    return () => {
      isMounted = false;
    };
  }, [isCustomer]);

  /* =========================================
     CUSTOMER LOGIN CHECK
  ========================================= */

  const requireCustomerLogin = (action) => {
    if (isCustomer) return true;

    setActionNotice(
      `Please log in with a customer account to ${action}. Redirecting to login...`
    );

    window.setTimeout(() => {
      navigate("/login", {
        state: { from: location },
      });
    }, 900);

    return false;
  };

  /* =========================================
     FETCH PRODUCTS AND CATEGORIES
  ========================================= */

  useEffect(() => {
    let isMounted = true;

    const loadShopData = async () => {
      try {
        setLoading(true);
        setError("");

        const firstResponse = await getProducts({
          page: 1,
          limit: API_PAGE_SIZE,
        });

        const firstPageProducts = extractArray(firstResponse);

        const totalPages = Math.max(
          1,
          Number(firstResponse?.pagination?.totalPages) || 1
        );

        let allProducts = [...firstPageProducts];

        for (let page = 2; page <= totalPages; page += 1) {
          const pageResponse = await getProducts({
            page,
            limit: API_PAGE_SIZE,
          });

          allProducts = [
            ...allProducts,
            ...extractArray(pageResponse),
          ];
        }

        let categoryNames = [];

        try {
          const categoryResponse = await getCategories();

          categoryNames = extractArray(categoryResponse)
            .filter((item) => item.is_active !== false)
            .map((item) => item.name)
            .filter(Boolean);
        } catch (categoryError) {
          console.error(
            "Category loading failed:",
            categoryError
          );
        }

        if (categoryNames.length === 0) {
          categoryNames = [
            ...new Set(
              allProducts
                .map((product) => product.categories?.name)
                .filter(Boolean)
            ),
          ];
        }

        if (!isMounted) return;

        setProducts(allProducts.map(normalizeProduct));

        setCategories([
          "All",
          ...categoryNames.filter((name) => name !== "All"),
        ]);
      } catch (err) {
        console.error("Shop API error:", err);

        if (isMounted) {
          setError(
            err.response?.data?.message ||
            err.message ||
            "Unable to load products. Please try again."
          );
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    loadShopData();

    return () => {
      isMounted = false;
    };
  }, []);

  /* =========================================
     ADD TO CART
  ========================================= */

  const handleAddToCart = async (product) => {
    if (!requireCustomerLogin("add products to your cart")) {
      return;
    }

    try {
      setActionNotice("");

      await addCartItem({
        productId: product.id,
        quantity: 1,
      });

      const updatedCart = await getCart();

      setCart(
        Array.isArray(updatedCart?.items)
          ? updatedCart.items
          : []
      );

      setActionNotice(`${product.name} added to your cart.`);
    } catch (err) {
      console.error("Add to cart failed:", err);

      setActionNotice(
        err.response?.data?.message ||
        "Unable to add this product to your cart."
      );
    }
  };

  /* =========================================
     WISHLIST
  ========================================= */

  const handleToggleWishlist = async (product) => {
    if (!requireCustomerLogin("use your wishlist")) {
      return;
    }

    try {
      setActionNotice("");

      if (wishlist.includes(product.id)) {
        await removeWishlistItem(product.id);

        setWishlist((previous) =>
          previous.filter((id) => id !== product.id)
        );

        setActionNotice(
          `${product.name} removed from your wishlist.`
        );
      } else {
        await addWishlistItem(product.id);

        setWishlist((previous) => [
          ...previous,
          product.id,
        ]);

        setActionNotice(
          `${product.name} added to your wishlist.`
        );
      }
    } catch (err) {
      console.error("Wishlist update failed:", err);

      setActionNotice(
        err.response?.data?.message ||
        "Unable to update your wishlist."
      );
    }
  };

  /* =========================================
     FILTER AND SORT PRODUCTS
  ========================================= */

  const filteredProducts = useMemo(() => {
    let result = [...products];

    if (category !== "All") {
      result = result.filter(
        (product) => product.category === category
      );
    }

    if (search.trim()) {
      const searchTerm = search.trim().toLowerCase();

      result = result.filter((product) =>
        [
          product.name,
          product.short_description,
          product.description,
          product.sku,
        ]
          .filter(Boolean)
          .some((value) =>
            value.toLowerCase().includes(searchTerm)
          )
      );
    }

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
  }, [products, category, search, sort]);

  /* =========================================
     PAGINATION
  ========================================= */

  const totalPages = Math.ceil(
    filteredProducts.length / PRODUCTS_PER_PAGE
  );

  const startIndex =
    (currentPage - 1) * PRODUCTS_PER_PAGE;

  const currentProducts = filteredProducts.slice(
    startIndex,
    startIndex + PRODUCTS_PER_PAGE
  );

  /* =========================================
     CART QUANTITY
  ========================================= */

  const getCartItem = (productId) => {
    return cart.find(
      (item) => item.product_id === productId
    );
  };

  /* =========================================
     CLEAR FILTERS
  ========================================= */

  const clearFilters = () => {
    setCategory("All");
    setSearch("");
    setSort("default");
    setCurrentPage(1);
  };

  /* =========================================
     RENDER
  ========================================= */

  return (
    <>
      <Navbar />

      <main className="shop-page">
        {actionNotice && (
          <div
            role="status"
            aria-live="polite"
            style={{
              margin: "12px auto",
              padding: "12px 18px",
              maxWidth: "1200px",
              borderRadius: "10px",
              background: "#542177",
              color: "#ffffff",
              fontSize: "14px",
              textAlign: "center",
            }}
          >
            {actionNotice}
          </div>
        )}

        <div className="shop-container">
          <section className="shop-toolbar">
            <div className="shop-toolbar-title">
              <h2>
                JP SMART TECH <span>LAB STORE</span>
              </h2>

              <p>Explore our products</p>
            </div>

            <div className="shop-toolbar-right">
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
                    <option key={item} value={item}>
                      {item === "All"
                        ? "All Categories"
                        : item}
                    </option>
                  ))}
                </select>
              </div>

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
                  <option value="default">Default</option>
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

          {loading && (
            <div className="shop-empty">
              <p>Loading products...</p>
            </div>
          )}

          {!loading && error && (
            <div className="shop-empty">
              <h3>Unable to load products</h3>
              <p>{error}</p>

              <button
                type="button"
                onClick={() => window.location.reload()}
              >
                Try Again
              </button>
            </div>
          )}

          {!loading && !error && currentProducts.length > 0 && (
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
                            {String(
                              product.name
                                .split(" ")
                                .map((word) => word[0])
                                .join("")
                                .slice(0, 3)
                            ).toUpperCase()}
                          </span>
                        )}
                      </Link>

                      <span className="product-stock">
                        Availability on request
                      </span>

                      <button
                        type="button"
                        className={`product-wishlist ${
                          isWishlisted ? "active" : ""
                        }`}
                        onClick={() =>
                          handleToggleWishlist(product)
                        }
                        aria-label={
                          isWishlisted
                            ? "Remove from wishlist"
                            : "Add to wishlist"
                        }
                        aria-pressed={isWishlisted}
                      >
                        <HeartIcon filled={isWishlisted} />
                      </button>
                    </div>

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

                      <div className="product-card-bottom">
                        <span className="product-price">
                          ₹
                          {product.price.toLocaleString("en-IN", {
                            maximumFractionDigits: 2,
                          })}
                        </span>

                        {cartItem && (
                          <span className="cart-quantity">
                            Qty: {cartItem.quantity}
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        className={`add-cart-btn ${
                          cartItem ? "added" : ""
                        }`}
                        onClick={() =>
                          handleAddToCart(product)
                        }
                      >
                        <CartIcon />

                        <span>
                          {cartItem
                            ? "Add Another"
                            : "Add to Cart"}
                        </span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </section>
          )}

          {!loading &&
            !error &&
            currentProducts.length === 0 && (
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

          {!loading && !error && totalPages > 1 && (
            <nav
              className="shop-pagination"
              aria-label="Product pagination"
            >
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

              {Array.from(
                { length: totalPages },
                (_, index) => index + 1
              ).map((page) => (
                <button
                  type="button"
                  key={page}
                  className={
                    currentPage === page ? "active" : ""
                  }
                  onClick={() => setCurrentPage(page)}
                >
                  {page}
                </button>
              ))}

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