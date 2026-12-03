
import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

import Navbar from "../components/layout/Navbar";
import Footer from "../components/layout/Footer";

import { getProducts } from "../services/productService";
import { getCategories } from "../services/categoryService";
import { getAuthSession } from "../services/api";
import { getCart, addCartItem } from "../services/cartService";
import {
  getWishlist,
  removeWishlistItem,
} from "../services/wishlistService";

import "../styles/products.css";
import "../styles/wishlist.css";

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
   API HELPERS
========================================= */

function extractArray(response) {
  if (Array.isArray(response)) return response;
  if (Array.isArray(response?.items)) return response.items;
  if (Array.isArray(response?.data)) return response.data;
  if (Array.isArray(response?.data?.items)) return response.data.items;
  if (Array.isArray(response?.data?.data)) return response.data.data;
  if (Array.isArray(response?.products)) return response.products;

  return [];
}

function extractPagination(response) {
  return (
    response?.pagination ||
    response?.data?.pagination ||
    response?.data?.data?.pagination ||
    {}
  );
}

function normalizeProduct(product) {
  const images = product.product_images || [];

  const primaryImage =
    images.find((image) => image.is_primary) || images[0];

  const pricePaise =
    product.sale_price_paise ??
    product.base_price_paise ??
    0;

  return {
    ...product,
    id: product.id,
    name: product.name || "Untitled Product",
    category: product.categories?.name || "Uncategorized",
    price: Number(pricePaise) / 100,
    image:
      primaryImage?.public_url ||
      primaryImage?.image_url ||
      primaryImage?.url ||
      product.image_url ||
      null,
  };
}

/* =========================================
   WISHLIST PAGE
========================================= */

export default function WishlistPage() {
  const navigate = useNavigate();
  const location = useLocation();

  const session = getAuthSession();

  const isCustomer = Boolean(
    session?.access_token &&
    session?.profile?.role === "customer"
  );

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState(["All"]);
  const [wishlistIds, setWishlistIds] = useState([]);
  const [cartItems, setCartItems] = useState([]);

  const [category, setCategory] = useState("All");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("default");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionNotice, setActionNotice] = useState("");
  const [busyProductIds, setBusyProductIds] = useState([]);

  /* =========================================
     LOAD PRODUCTS AND CATEGORIES
  ========================================= */

  useEffect(() => {
    let isMounted = true;

    async function loadProductsAndCategories() {
      try {
        setLoading(true);
        setError("");

        let allProducts = [];
        let page = 1;
        let totalPages = 1;

        do {
          const response = await getProducts({
            page,
            limit: API_PAGE_SIZE,
          });

          const pageProducts = extractArray(response);

          allProducts = [...allProducts, ...pageProducts];

          const pagination = extractPagination(response);

          totalPages = Math.max(
            1,
            Number(
              pagination.totalPages ??
              pagination.total_pages ??
              pagination.pages ??
              1
            )
          );

          if (pageProducts.length === 0) break;

          page += 1;
        } while (page <= totalPages);

        let categoryNames = [];

        try {
          const categoryResponse = await getCategories();

          categoryNames = extractArray(categoryResponse)
            .filter((item) => item.is_active !== false)
            .map((item) => item.name)
            .filter(Boolean);
        } catch (categoryError) {
          console.error(
            "Wishlist category loading failed:",
            categoryError
          );
        }

        const normalizedProducts = allProducts
          .filter((product) => product.status === "active")
          .map(normalizeProduct);

        const fallbackCategories = [
          ...new Set(
            normalizedProducts
              .map((product) => product.category)
              .filter((name) => name !== "Uncategorized")
          ),
        ];

        if (!isMounted) return;

        setProducts(normalizedProducts);

        setCategories([
          "All",
          ...new Set(
            categoryNames.length
              ? categoryNames
              : fallbackCategories
          ),
        ]);
      } catch (fetchError) {
        console.error(
          "Wishlist product loading failed:",
          fetchError
        );

        if (isMounted) {
          setError(
            fetchError?.response?.data?.message ||
            fetchError?.message ||
            "Unable to load products. Please try again."
          );
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    loadProductsAndCategories();

    return () => {
      isMounted = false;
    };
  }, []);

  /* =========================================
     LOAD CUSTOMER WISHLIST AND CART
  ========================================= */

  useEffect(() => {
    let isMounted = true;

    async function loadCustomerWishlistAndCart() {
      if (!isCustomer) {
        setWishlistIds([]);
        setCartItems([]);
        return;
      }

      try {
        const [wishlistResponse, cartResponse] =
          await Promise.all([
            getWishlist(),
            getCart(),
          ]);

        if (!isMounted) return;

        const wishlist = extractArray(wishlistResponse);
        const cart = extractArray(cartResponse);

        setWishlistIds(
          wishlist
            .map(
              (item) =>
                item.product_id ??
                item.product?.id ??
                item.id
            )
            .filter(
              (id) => id !== undefined && id !== null
            )
        );

        setCartItems(cart);
      } catch (loadError) {
        console.error(
          "Customer wishlist/cart loading failed:",
          loadError
        );

        if (isMounted) {
          setActionNotice(
            loadError?.response?.data?.message ||
            "Unable to load your saved products. Please refresh the page."
          );
        }
      }
    }

    loadCustomerWishlistAndCart();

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
     FILTER WISHLIST PRODUCTS
  ========================================= */

  const wishlistProducts = useMemo(
    () =>
      products.filter((product) =>
        wishlistIds.includes(product.id)
      ),
    [products, wishlistIds]
  );

  const filteredProducts = useMemo(() => {
    let result = [...wishlistProducts];

    if (category !== "All") {
      result = result.filter(
        (product) => product.category === category
      );
    }

    if (search.trim()) {
      const term = search.trim().toLowerCase();

      result = result.filter((product) =>
        [
          product.name,
          product.short_description,
          product.description,
          product.sku,
          product.category,
        ]
          .filter(Boolean)
          .some((value) =>
            String(value).toLowerCase().includes(term)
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
  }, [wishlistProducts, category, search, sort]);

  /* =========================================
     CART ITEM
  ========================================= */

  const getCartItem = (productId) =>
    cartItems.find(
      (item) => item.product_id === productId
    );

  /* =========================================
     BUSY STATE
  ========================================= */

  const setProductBusy = (productId, busy) => {
    setBusyProductIds((current) =>
      busy
        ? [...new Set([...current, productId])]
        : current.filter((id) => id !== productId)
    );
  };

  /* =========================================
     REMOVE FROM WISHLIST
  ========================================= */

  const handleRemoveFromWishlist = async (product) => {
    if (!requireCustomerLogin("manage your wishlist")) {
      return;
    }

    setProductBusy(product.id, true);
    setActionNotice("");

    try {
      await removeWishlistItem(product.id);

      setWishlistIds((current) =>
        current.filter((id) => id !== product.id)
      );

      setActionNotice(
        `${product.name} removed from your wishlist.`
      );
    } catch (removeError) {
      console.error(
        "Remove wishlist item failed:",
        removeError
      );

      setActionNotice(
        removeError?.response?.data?.message ||
        "Unable to remove this product from your wishlist."
      );
    } finally {
      setProductBusy(product.id, false);
    }
  };

  /* =========================================
     CLEAR WISHLIST
  ========================================= */

  const handleClearWishlist = async () => {
    if (!requireCustomerLogin("clear your wishlist")) {
      return;
    }

    if (wishlistIds.length === 0) return;

    const confirmed = window.confirm(
      "Are you sure you want to remove all saved products from your wishlist?"
    );

    if (!confirmed) return;

    setActionNotice("");

    try {
      await Promise.all(
        wishlistIds.map((id) => removeWishlistItem(id))
      );

      setWishlistIds([]);
      setActionNotice("Your wishlist has been cleared.");
    } catch (clearError) {
      console.error("Clear wishlist failed:", clearError);

      try {
        const refreshed = await getWishlist();

        setWishlistIds(
          extractArray(refreshed)
            .map(
              (item) =>
                item.product_id ??
                item.product?.id ??
                item.id
            )
            .filter(
              (id) => id !== undefined && id !== null
            )
        );
      } catch {
        // Preserve the current local state if refresh fails.
      }

      setActionNotice(
        clearError?.response?.data?.message ||
        "Some wishlist items could not be removed. Please try again."
      );
    }
  };

  /* =========================================
     ADD TO CART
  ========================================= */

  const handleAddToCart = async (product) => {
    if (!requireCustomerLogin("add products to your cart")) {
      return;
    }

    setProductBusy(product.id, true);
    setActionNotice("");

    try {
      await addCartItem({
        productId: product.id,
        quantity: 1,
      });

      const refreshedCart = await getCart();

      setCartItems(extractArray(refreshedCart));

      setActionNotice(
        `${product.name} added to your cart.`
      );
    } catch (cartError) {
      console.error("Add to cart failed:", cartError);

      setActionNotice(
        cartError?.response?.data?.message ||
        "Unable to add this product to your cart."
      );
    } finally {
      setProductBusy(product.id, false);
    }
  };

  /* =========================================
     CLEAR FILTERS
  ========================================= */

  const clearFilters = () => {
    setCategory("All");
    setSearch("");
    setSort("default");
  };

  /* =========================================
     RENDER
  ========================================= */

  return (
    <>
      <Navbar />

      <main className="shop-page wishlist-page">

        {/* ACTION MESSAGE */}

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

          {/* TOOLBAR */}

          <section className="shop-toolbar">

            <div className="shop-toolbar-title">
              <h2>
                MY WISHLIST <span>COLLECTION</span>
              </h2>

              <p>Your favourite products in one place</p>
            </div>

            <div className="shop-toolbar-right">

              <div className="shop-search">
                <SearchIcon />

                <input
                  type="search"
                  placeholder="Search wishlist..."
                  value={search}
                  onChange={(event) =>
                    setSearch(event.target.value)
                  }
                />
              </div>

              <div className="shop-category">
                <label htmlFor="wishlist-category">
                  Category
                </label>

                <select
                  id="wishlist-category"
                  value={category}
                  onChange={(event) =>
                    setCategory(event.target.value)
                  }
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
                <label htmlFor="wishlist-sort">
                  Sort By
                </label>

                <select
                  id="wishlist-sort"
                  value={sort}
                  onChange={(event) =>
                    setSort(event.target.value)
                  }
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

          {/* WISHLIST INFORMATION */}

          <div className="wishlist-info">
            <div>
              <h3>
                Saved Products{" "}
                <span>({wishlistIds.length})</span>
              </h3>

              <p>
                Products you've added to your wishlist
              </p>
            </div>

            {wishlistIds.length > 0 && (
              <button
                type="button"
                className="wishlist-clear-btn"
                onClick={handleClearWishlist}
              >
                <HeartIcon filled />
                Clear Wishlist
              </button>
            )}
          </div>

          {/* LOADING */}

          {loading && (
            <div className="shop-empty">
              <p>Loading your wishlist...</p>
            </div>
          )}

          {/* ERROR */}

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

          {/* LOGIN REQUIRED */}

          {!loading && !error && !isCustomer && (
            <div className="shop-empty">
              <HeartIcon />

              <h3>Log in to view your wishlist</h3>

              <p>
                Your saved products are available with your
                customer account.
              </p>

              <Link
                to="/login"
                state={{ from: location }}
                className="wishlist-shop-link"
              >
                Customer Login
              </Link>
            </div>
          )}

          {/* WISHLIST PRODUCTS */}

          {!loading &&
            !error &&
            isCustomer &&
            filteredProducts.length > 0 && (
              <section className="products-grid">

                {filteredProducts.map((product) => {
                  const cartItem = getCartItem(product.id);

                  const busy =
                    busyProductIds.includes(product.id);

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
                              {product.name
                                .split(" ")
                                .map((word) => word[0])
                                .join("")
                                .slice(0, 3)
                                .toUpperCase()}
                            </span>
                          )}
                        </Link>

                        <span className="product-stock">
                          Availability on request
                        </span>

                        <button
                          type="button"
                          className="product-wishlist active"
                          onClick={() =>
                            handleRemoveFromWishlist(product)
                          }
                          aria-label={`Remove ${product.name} from wishlist`}
                          title="Remove from wishlist"
                          disabled={busy}
                        >
                          <HeartIcon filled />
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

                        <div className="product-card-bottom">

                          <span className="product-price">
                            ₹
                            {product.price.toLocaleString(
                              "en-IN",
                              {
                                maximumFractionDigits: 2,
                              }
                            )}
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
                          onClick={() =>
                            handleAddToCart(product)
                          }
                          disabled={busy}
                        >
                          <CartIcon />

                          <span>
                            {busy
                              ? "Please wait..."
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
            )}

          {/* EMPTY STATE */}

          {!loading &&
            !error &&
            isCustomer &&
            filteredProducts.length === 0 && (
              <div className="shop-empty">

                <HeartIcon />

                <h3>
                  {wishlistIds.length === 0
                    ? "Your wishlist is empty"
                    : wishlistProducts.length === 0
                      ? "Saved products are unavailable"
                      : "No products found"}
                </h3>

                <p>
                  {wishlistIds.length === 0
                    ? "Explore our collection and save your favourite products."
                    : wishlistProducts.length === 0
                      ? "Your saved products are not currently available in the active product collection."
                      : "Try changing your search or category filters."}
                </p>

                {wishlistIds.length === 0 ||
                wishlistProducts.length === 0 ? (
                  <Link
                    to="/shop"
                    className="wishlist-shop-link"
                  >
                    Explore Products →
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={clearFilters}
                  >
                    Clear Filters
                  </button>
                )}

              </div>
            )}

        </div>
      </main>

      <Footer />
    </>
  );
}
