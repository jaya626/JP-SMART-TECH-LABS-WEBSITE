
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

import Navbar from "../components/layout/Navbar";
import Footer from "../components/layout/Footer";
import SmartImage from "../components/common/SmartImage";

import { getApiErrorMessage, getAuthSession, isSignedIn } from "../services/api";
import { getCart, addCartItem } from "../services/cartService";
import {
  clearWishlist,
  getWishlist,
  removeWishlistItem,
} from "../services/wishlistService";
import useShopCountsStore from "../store/shopCountsStore";

import "../styles/products.css";
import "../styles/wishlist.css";
import { formatRupeeAmount } from "../utils/money";

const NOTICE_DURATION_MS = 3500;
const LOGIN_REDIRECT_DELAY_MS = 900;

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
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="m16 16 4 4" />
    </svg>
  );
}

/* =========================================
   HELPERS
========================================= */

const getInitials = (name = "") =>
  name
    .split(" ")
    .map((word) => word[0])
    .join("")
    .slice(0, 3)
    .toUpperCase();

// One wishlist entry from the API (product is nested and may be null
// when it was archived: such items stay listed so they can be removed).
function normalizeWishlistItem(item) {
  const product = item.products;
  const image = product?.product_images?.[0] || null;
  const salePaise = product?.sale_price_paise;
  const basePaise = Number(product?.base_price_paise ?? 0);

  return {
    id: item.product_id,
    savedAt: item.created_at,
    name: product?.name || "Product unavailable",
    category: product?.categories?.name || "Uncategorized",
    short_description: product?.short_description || "",
    price: (salePaise != null ? Number(salePaise) : basePaise) / 100,
    originalPrice: salePaise != null ? basePaise / 100 : null,
    image: image?.image_url || null,
    imageAlt: image?.alt_text || product?.name || "",
    available: product?.status === "active",
    needsDetails: Boolean(product?.requires_customization),
  };
}

const formatRupees = (value) =>
  formatRupeeAmount(value);

/* =========================================
   WISHLIST PAGE
========================================= */

export default function WishlistPage() {
  const navigate = useNavigate();
  const location = useLocation();

  const session = getAuthSession();

  const isCustomer = Boolean(
    isSignedIn(session) &&
    session?.profile?.role === "customer"
  );

  const [products, setProducts] = useState([]);
  const [cartItems, setCartItems] = useState([]);

  const [category, setCategory] = useState("All");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("default");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionNotice, setActionNotice] = useState("");
  const [busyProductIds, setBusyProductIds] = useState([]);
  const [clearing, setClearing] = useState(false);

  const redirectTimerRef = useRef(null);

  /* =========================================
     LOAD WISHLIST (WITH PRODUCTS) AND CART
  ========================================= */

  const loadWishlist = useCallback(async () => {
    if (!isCustomer) {
      setProducts([]);
      setCartItems([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const [wishlist, cart] = await Promise.all([
        getWishlist(),
        getCart().catch(() => null),
      ]);

      const items = (wishlist?.items || []).map(normalizeWishlistItem);

      setProducts(items);
      useShopCountsStore.getState().setWishlistCount(items.length);

      if (cart) {
        setCartItems(cart.items || []);
        useShopCountsStore.getState().setCartFromResponse(cart);
      }
    } catch (loadError) {
      console.error("Wishlist loading failed:", loadError);
      setError(
        getApiErrorMessage(loadError, "Unable to load your wishlist. Please try again.")
      );
    } finally {
      setLoading(false);
    }
  }, [isCustomer]);

  useEffect(() => {
    loadWishlist();
  }, [loadWishlist]);

  useEffect(() => {
    if (!actionNotice) return undefined;

    const timer = window.setTimeout(() => setActionNotice(""), NOTICE_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [actionNotice]);

  useEffect(
    () => () => window.clearTimeout(redirectTimerRef.current),
    []
  );

  /* =========================================
     CUSTOMER LOGIN CHECK
  ========================================= */

  const requireCustomerLogin = (action) => {
    if (isCustomer) return true;

    setActionNotice(
      `Please log in with a customer account to ${action}. Redirecting to login...`
    );

    window.clearTimeout(redirectTimerRef.current);
    redirectTimerRef.current = window.setTimeout(() => {
      navigate("/login", {
        state: { from: location },
      });
    }, LOGIN_REDIRECT_DELAY_MS);

    return false;
  };

  /* =========================================
     CATEGORIES (from the saved products)
  ========================================= */

  const categories = useMemo(
    () => [
      "All",
      ...new Set(
        products
          .filter((product) => product.available)
          .map((product) => product.category)
      ),
    ],
    [products]
  );

  // Reset a category filter that no longer has products.
  useEffect(() => {
    if (!categories.includes(category)) setCategory("All");
  }, [categories, category]);

  /* =========================================
     FILTER WISHLIST PRODUCTS
  ========================================= */

  const wishlistProducts = products;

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

    // Unavailable products always go last.
    return result.sort(
      (a, b) => Number(b.available) - Number(a.available)
    );
  }, [wishlistProducts, category, search, sort]);

  /* =========================================
     CART QUANTITY (all materials of a product)
  ========================================= */

  const cartQuantities = useMemo(() => {
    const quantities = new Map();

    cartItems.forEach((item) => {
      quantities.set(
        item.product_id,
        (quantities.get(item.product_id) || 0) + Number(item.quantity || 0)
      );
    });

    return quantities;
  }, [cartItems]);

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

  const removeLocally = (productId) => {
    setProducts((current) => {
      const next = current.filter((item) => item.id !== productId);
      useShopCountsStore.getState().setWishlistCount(next.length);
      return next;
    });
  };

  /* =========================================
     REMOVE FROM WISHLIST
  ========================================= */

  const handleRemoveFromWishlist = async (product) => {
    if (busyProductIds.includes(product.id) || clearing) return;

    if (!requireCustomerLogin("manage your wishlist")) {
      return;
    }

    setProductBusy(product.id, true);
    setActionNotice("");

    try {
      await removeWishlistItem(product.id);
      removeLocally(product.id);
      setActionNotice(`${product.name} removed from your wishlist.`);
    } catch (removeError) {
      // Already removed (for example in another tab).
      if (removeError?.status === 404) {
        removeLocally(product.id);
        return;
      }

      console.error("Remove wishlist item failed:", removeError);
      setActionNotice(
        getApiErrorMessage(removeError, "Unable to remove this product from your wishlist.")
      );
    } finally {
      setProductBusy(product.id, false);
    }
  };

  /* =========================================
     CLEAR WISHLIST (one request)
  ========================================= */

  const handleClearWishlist = async () => {
    if (!requireCustomerLogin("clear your wishlist")) {
      return;
    }

    if (products.length === 0 || clearing) return;

    const confirmed = window.confirm(
      "Are you sure you want to remove all saved products from your wishlist?"
    );

    if (!confirmed) return;

    setClearing(true);
    setActionNotice("");

    try {
      await clearWishlist();

      setProducts([]);
      useShopCountsStore.getState().setWishlistCount(0);
      setActionNotice("Your wishlist has been cleared.");
    } catch (clearError) {
      console.error("Clear wishlist failed:", clearError);
      setActionNotice(
        getApiErrorMessage(clearError, "Unable to clear your wishlist. Please try again.")
      );
    } finally {
      setClearing(false);
    }
  };

  /* =========================================
     ADD TO CART
  ========================================= */

  const handleAddToCart = async (product) => {
    if (busyProductIds.includes(product.id) || !product.available) return;

    // Personalised: the customer adds their photo or text on its page.
    if (product.needsDetails) {
      navigate(`/product/${product.id}`);
      return;
    }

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

      setCartItems(refreshedCart?.items || []);
      useShopCountsStore.getState().setCartFromResponse(refreshedCart);

      setActionNotice(`${product.name} added to your cart.`);
    } catch (cartError) {
      console.error("Add to cart failed:", cartError);
      setActionNotice(
        getApiErrorMessage(cartError, "Unable to add this product to your cart.")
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

  const savedCount = products.length;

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
            className="wishlist-notice"
          >
            {actionNotice}
          </div>
        )}

        <div className="shop-container">

          {/* TOOLBAR */}

          <section className="shop-toolbar">

            <div className="shop-toolbar-title">
              <h1>
                MY WISHLIST <span>COLLECTION</span>
              </h1>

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
                  aria-label="Search wishlist"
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
                {!loading && <span>({savedCount})</span>}
              </h3>

              <p>
                Products you've added to your wishlist
              </p>
            </div>

            {savedCount > 0 && (
              <button
                type="button"
                className="wishlist-clear-btn"
                onClick={handleClearWishlist}
                disabled={clearing}
              >
                <HeartIcon filled />
                {clearing ? "Clearing..." : "Clear Wishlist"}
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
              <h3>Unable to load your wishlist</h3>
              <p>{error}</p>

              <button
                type="button"
                onClick={loadWishlist}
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
              <section className="products-grid" aria-busy={clearing}>

                {filteredProducts.map((product) => {
                  const cartQuantity = cartQuantities.get(product.id) || 0;

                  const busy =
                    busyProductIds.includes(product.id);

                  return (
                    <article
                      className={`product-card ${product.available ? "" : "is-unavailable"}`}
                      key={product.id}
                    >

                      {/* PRODUCT IMAGE */}

                      <div className="product-image">

                        <Link
                          to={product.available ? `/product/${product.id}` : "/shop"}
                          className="product-image-link"
                          aria-label={`View ${product.name}`}
                        >
                          {product.image ? (
                            <SmartImage
                              src={product.image}
                              sizes="(max-width: 800px) 50vw, 340px"
                              loading="lazy"
                              alt={product.imageAlt}
                            />
                          ) : (
                            <span className="product-image-symbol" aria-hidden="true">
                              {product.available ? getInitials(product.name) : "!"}
                            </span>
                          )}
                        </Link>

                        {!product.available && (
                          <span className="product-stock">
                            No longer available
                          </span>
                        )}

                        <button
                          type="button"
                          className="product-wishlist active"
                          onClick={() =>
                            handleRemoveFromWishlist(product)
                          }
                          aria-label={`Remove ${product.name} from wishlist`}
                          title="Remove from wishlist"
                          disabled={busy || clearing}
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
                          to={product.available ? `/product/${product.id}` : "/shop"}
                          className="product-title-link"
                        >
                          <h3>{product.name}</h3>
                        </Link>

                        <div className="product-card-bottom">

                          <span className="product-price">
                            {product.available ? (
                              <>
                                ₹{formatRupees(product.price)}
                                {product.originalPrice != null && (
                                  <span className="product-old-price">
                                    <span className="sr-only">Original price: </span>
                                    ₹{formatRupees(product.originalPrice)}
                                  </span>
                                )}
                              </>
                            ) : (
                              "Unavailable"
                            )}
                          </span>

                          {cartQuantity > 0 && (
                            <span className="cart-quantity">
                              In cart: {cartQuantity}
                            </span>
                          )}

                        </div>

                        {/* ADD TO CART */}

                        <button
                          type="button"
                          className={`add-cart-btn ${
                            cartQuantity > 0 ? "added" : ""
                          }`}
                          onClick={() =>
                            handleAddToCart(product)
                          }
                          disabled={busy || clearing || !product.available}
                        >
                          <CartIcon />

                          <span>
                            {!product.available
                              ? "Unavailable"
                              : busy
                                ? "Please wait..."
                                : product.needsDetails
                                  ? "Personalise"
                                : cartQuantity > 0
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
                  {savedCount === 0
                    ? "Your wishlist is empty"
                    : "No products found"}
                </h3>

                <p>
                  {savedCount === 0
                    ? "Explore our collection and save your favourite products."
                    : "Try changing your search or category filters."}
                </p>

                {savedCount === 0 ? (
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
