
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  Link,
  useNavigate,
  useLocation,
  useSearchParams,
} from "react-router-dom";

import Navbar from "../components/layout/Navbar";
import Footer from "../components/layout/Footer";

import { getProducts } from "../services/productService";
import { getCategories } from "../services/categoryService";
import { getAuthSession } from "../services/api";
import useShopCountsStore from "../store/shopCountsStore";

import {
  getCart,
  addCartItem,
  updateCartItem,
  removeCartItem,
} from "../services/cartService";

import LoginPrompt from "../components/common/LoginPrompt";

import {
  getWishlist,
  addWishlistItem,
  removeWishlistItem,
} from "../services/wishlistService";

import "../styles/products.css";
import { formatRupeeAmount } from "../utils/money";
import { PRINT_MATERIALS } from "../data/printMaterials";

const PRINT_MATERIAL_NAMES = PRINT_MATERIALS.map((material) => material.name).join(", ");

/* =========================================
   CONFIGURATION
========================================= */

const API_PAGE_SIZE = 12;
const SEARCH_DEBOUNCE_MS = 350;
const NOTICE_DURATION_MS = 3500;

// Values must match PRODUCT_SORT_OPTIONS in the backend validators.
const SORT_OPTIONS = [
  { value: "newest", label: "Newest" },
  { value: "price_asc", label: "Price: Low to High" },
  { value: "price_desc", label: "Price: High to Low" },
  { value: "name_asc", label: "Name: A to Z" },
];

const DEFAULT_SORT = "newest";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/* =========================================
   ICONS
========================================= */

function HeartIcon({ filled = false }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z" />
    </svg>
  );
}

function CartIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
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
   API RESPONSE HELPERS
========================================= */

const extractArray = (response) => {
  if (Array.isArray(response)) {
    return response;
  }

  if (Array.isArray(response?.data)) {
    return response.data;
  }

  return [];
};

const readPagination = (response, requestedPage) => {
  const pagination = response?.pagination || {};

  return {
    page: Number(pagination.page) || requestedPage,
    total: Number(pagination.total) || 0,
    totalPages: Number(pagination.totalPages) || 0,
  };
};

const getErrorMessage = (err, fallback) =>
  err?.data?.message ||
  err?.response?.data?.message ||
  err?.message ||
  fallback;

const getProductImage = (product) => {
  const images = product?.product_images || [];

  const primaryImage =
    images.find((image) => image.is_primary) ||
    images[0];

  return (
    primaryImage?.image_url ||
    primaryImage?.public_url ||
    primaryImage?.url ||
    product?.image_url ||
    product?.image ||
    null
  );
};

const normalizeProduct = (product) => {
  const basePrice =
    Number(product?.base_price_paise ?? 0) / 100;

  const salePrice =
    product?.sale_price_paise != null
      ? Number(product.sale_price_paise) / 100
      : null;

  const hasDiscount =
    salePrice !== null &&
    salePrice > 0 &&
    basePrice > 0 &&
    salePrice < basePrice;

  return {
    ...product,

    id: product.id,

    name: product.name || "Untitled Product",

    category:
      product.categories?.name ||
      "Uncategorized",

    price: hasDiscount ? salePrice : basePrice,

    originalPrice: hasDiscount ? basePrice : null,

    discountPercentage: hasDiscount
      ? Math.round(
          ((basePrice - salePrice) / basePrice) * 100
        )
      : 0,

    image: getProductImage(product),
  };
};

const formatPrice = (price) =>
  formatRupeeAmount(Number(price || 0));

/* =========================================
   PRODUCTS PAGE
========================================= */

export default function ProductsPage() {
  /* ROUTER */

  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  /* =========================================
     FILTERS (stored in the URL so they can be
     shared, bookmarked and restored with Back)
  ========================================= */

  const searchQuery = (searchParams.get("q") || "").trim();

  // ?category= takes a category id or its slug (the home page links by slug).
  const categoryParam = searchParams.get("category") || "";
  const [categories, setCategories] = useState([]);
  const [categoriesLoaded, setCategoriesLoaded] = useState(false);
  const categoryIsId = UUID_PATTERN.test(categoryParam);
  const categoryId = categoryIsId
    ? categoryParam
    : categories.find(
        (item) => item.slug && item.slug.toLowerCase() === categoryParam.toLowerCase()
      )?.id || "";
  // A slug can only be resolved once the categories have loaded.
  const waitingForCategory = Boolean(categoryParam && !categoryIsId && !categoriesLoaded);

  const sortParam = searchParams.get("sort") || "";
  const sort = SORT_OPTIONS.some(
    (option) => option.value === sortParam
  )
    ? sortParam
    : DEFAULT_SORT;

  const hasActiveFilters = Boolean(
    searchQuery || categoryId || sort !== DEFAULT_SORT
  );

  const [searchInput, setSearchInput] = useState(searchQuery);

  const updateFilters = useCallback(
    (changes) => {
      setSearchParams(
        (previous) => {
          const next = new URLSearchParams(previous);

          Object.entries(changes).forEach(([key, value]) => {
            if (value) {
              next.set(key, value);
            } else {
              next.delete(key);
            }
          });

          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  // Send the search to the server after the user stops typing.
  useEffect(() => {
    const trimmed = searchInput.trim();

    if (trimmed === searchQuery) {
      return undefined;
    }

    const timer = window.setTimeout(() => {
      updateFilters({ q: trimmed });
    }, SEARCH_DEBOUNCE_MS);

    return () => window.clearTimeout(timer);
  }, [searchInput, searchQuery, updateFilters]);

  // Keep the input in sync when the URL changes (Back button, Clear Filters).
  useEffect(() => {
    setSearchInput((previous) =>
      previous.trim() === searchQuery
        ? previous
        : searchQuery
    );
  }, [searchQuery]);

  /* PRODUCTS */

  const [products, setProducts] = useState([]);
  const [pagination, setPagination] = useState({
    page: 0,
    total: 0,
    totalPages: 0,
  });

  /* LOADING STATES */

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState("");

  const sentinelRef = useRef(null);
  const loadingMoreRef = useRef(false);

  // Each new search gets a new id. Responses from an older
  // search are ignored, so results never mix.
  const requestIdRef = useRef(0);

  const hasMore = pagination.page < pagination.totalPages;

  /* CUSTOMER DATA */

  const [cart, setCart] = useState([]);
  const [wishlist, setWishlist] = useState([]);
  const [pendingActions, setPendingActions] = useState(
    () => new Set()
  );
  const [actionNotice, setActionNotice] = useState("");
  const [loginPrompt, setLoginPrompt] = useState("");

  const session = getAuthSession();
  const isLoggedIn = Boolean(session?.access_token);

  const isCustomer = Boolean(
    isLoggedIn &&
    session?.profile?.role === "customer"
  );

  /* =========================================
     QUERY PARAMETERS FOR THE API
  ========================================= */

  const queryParams = useMemo(
    () => ({
      limit: API_PAGE_SIZE,
      sort,
      ...(searchQuery ? { search: searchQuery } : {}),
      ...(categoryId ? { categoryId } : {}),
    }),
    [sort, searchQuery, categoryId]
  );

  /* =========================================
     LOAD CATEGORIES (once)
  ========================================= */

  useEffect(() => {
    let isMounted = true;

    getCategories()
      .then((response) => {
        if (!isMounted) return;

        setCategories(
          extractArray(response)
            .filter((item) => item?.id && item?.name)
            .map((item) => ({
              id: item.id,
              name: item.name,
              slug: item.slug || "",
            }))
        );
      })
      .catch((err) => {
        console.error("Category loading error:", err);
      })
      .finally(() => {
        if (isMounted) setCategoriesLoaded(true);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  /* =========================================
     LOAD CUSTOMER CART AND WISHLIST
  ========================================= */

  // Keep the Navbar badges in step with this page's cart and wishlist
  // (only after they were loaded, so the initial empty state is not pushed).
  const customerDataLoadedRef = useRef(false);

  useEffect(() => {
    if (!customerDataLoadedRef.current) return;

    const counts = useShopCountsStore.getState();

    counts.setCartCount(
      cart.reduce((total, item) => total + Number(item.quantity || 0), 0)
    );
    counts.setWishlistCount(wishlist.length);
  }, [cart, wishlist]);

  const refreshCart = useCallback(async () => {
    const cartData = await getCart();

    setCart(
      Array.isArray(cartData?.items)
        ? cartData.items
        : []
    );
  }, []);

  useEffect(() => {
    if (!isCustomer) {
      setCart([]);
      setWishlist([]);
      return undefined;
    }

    let isMounted = true;

    const loadCustomerData = async () => {
      try {
        const [cartData, wishlistData] =
          await Promise.all([
            getCart(),
            getWishlist(),
          ]);

        if (!isMounted) return;

        customerDataLoadedRef.current = true;

        setCart(
          Array.isArray(cartData?.items)
            ? cartData.items
            : []
        );

        setWishlist(
          Array.isArray(wishlistData?.items)
            ? wishlistData.items.map(
                (item) => item.product_id
              )
            : []
        );
      } catch (err) {
        console.error(
          "Customer shopping data error:",
          err
        );
      }
    };

    loadCustomerData();

    return () => {
      isMounted = false;
    };
  }, [isCustomer]);

  /* =========================================
     LOAD FIRST PAGE (runs again when filters change)
  ========================================= */

  const loadFirstPage = useCallback(async () => {
    const requestId = ++requestIdRef.current;

    setLoading(true);
    setError("");
    setLoadMoreError("");

    try {
      const response = await getProducts({
        ...queryParams,
        page: 1,
      });

      if (requestId !== requestIdRef.current) return;

      setProducts(
        extractArray(response).map(normalizeProduct)
      );

      setPagination(readPagination(response, 1));
    } catch (err) {
      if (requestId !== requestIdRef.current) return;

      console.error("Shop loading error:", err);

      setProducts([]);
      setPagination({ page: 0, total: 0, totalPages: 0 });
      setError(
        getErrorMessage(
          err,
          "Unable to load products. Please try again."
        )
      );
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [queryParams]);

  useEffect(() => {
    if (waitingForCategory) return;
    loadFirstPage();
  }, [loadFirstPage, waitingForCategory]);

  // Ignore any responses that arrive after the page is closed.
  useEffect(
    () => () => {
      requestIdRef.current += 1;
    },
    []
  );

  /* =========================================
     LOAD MORE PRODUCTS
  ========================================= */

  const loadMore = useCallback(async () => {
    if (loadingMoreRef.current) return;

    const requestId = requestIdRef.current;
    const page = pagination.page + 1;

    loadingMoreRef.current = true;
    setLoadingMore(true);
    setLoadMoreError("");

    try {
      const response = await getProducts({
        ...queryParams,
        page,
      });

      if (requestId !== requestIdRef.current) return;

      const newProducts = extractArray(response).map(
        normalizeProduct
      );

      setProducts((previous) => {
        const existingIds = new Set(
          previous.map((product) => product.id)
        );

        return [
          ...previous,
          ...newProducts.filter(
            (product) => !existingIds.has(product.id)
          ),
        ];
      });

      const nextPagination = readPagination(response, page);

      // Stop if the server returned nothing, even if the total says otherwise.
      setPagination(
        newProducts.length === 0
          ? { ...nextPagination, totalPages: page }
          : nextPagination
      );
    } catch (err) {
      if (requestId !== requestIdRef.current) return;

      console.error("Load more products error:", err);

      setLoadMoreError(
        "Unable to load more products. Please try again."
      );
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, [pagination.page, queryParams]);

  /* =========================================
     INFINITE SCROLL
  ========================================= */

  useEffect(() => {
    const sentinel = sentinelRef.current;

    if (
      !sentinel ||
      !hasMore ||
      loading ||
      loadingMore ||
      loadMoreError
    ) {
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadMore();
        }
      },
      {
        root: null,
        rootMargin: "400px",
        threshold: 0,
      }
    );

    observer.observe(sentinel);

    return () => observer.disconnect();
  }, [
    hasMore,
    loading,
    loadingMore,
    loadMoreError,
    loadMore,
  ]);

  /* =========================================
     NOTICES
  ========================================= */

  useEffect(() => {
    if (!actionNotice) return undefined;

    const timer = window.setTimeout(
      () => setActionNotice(""),
      NOTICE_DURATION_MS
    );

    return () => window.clearTimeout(timer);
  }, [actionNotice]);

  /* =========================================
     CUSTOMER LOGIN CHECK
  ========================================= */

  const requireCustomerLogin = (action) => {
    if (isCustomer) {
      return true;
    }

    // Logged in, but as a seller or admin: explain, don't redirect.
    if (isLoggedIn) {
      setActionNotice(
        `Only customer accounts can ${action}.`
      );
      return false;
    }

    // Signed out: ask first, and only go to the login page if they choose to.
    setLoginPrompt(action);
    return false;
  };

  /* =========================================
     PENDING ACTIONS (prevent double clicks)
  ========================================= */

  const isPending = (key) => pendingActions.has(key);

  const setPending = (key, pending) => {
    setPendingActions((previous) => {
      const next = new Set(previous);

      if (pending) {
        next.add(key);
      } else {
        next.delete(key);
      }

      return next;
    });
  };

  /* =========================================
     ADD TO CART
  ========================================= */

  const handleAddToCart = async (product) => {
    const actionKey = `cart:${product.id}`;

    if (isPending(actionKey)) return;

    if (!requireCustomerLogin("add products to the cart")) {
      return;
    }

    setPending(actionKey, true);

    try {
      await addCartItem({
        productId: product.id,
        quantity: 1,
      });

      await refreshCart();

      setActionNotice(
        `${product.name} added to your cart.`
      );
    } catch (err) {
      console.error("Add to cart error:", err);

      setActionNotice(
        getErrorMessage(err, "Unable to add product to cart.")
      );
    } finally {
      setPending(actionKey, false);
    }
  };

  /* =========================================
     CART QUANTITY STEPPER (on the product card)
  ========================================= */

  // The shop adds products without a material, so the stepper works on
  // that line; if there is none, it uses the product's first cart line.
  const cartLineFor = (productId) => {
    const lines = cart.filter((item) => item.product_id === productId);
    return lines.find((item) => !item.material_id) || lines[0] || null;
  };

  const handleChangeQuantity = async (product, change) => {
    const actionKey = `cart:${product.id}`;
    const line = cartLineFor(product.id);

    if (!line || isPending(actionKey)) return;

    const next = Number(line.quantity || 0) + change;
    if (next > 99) {
      setActionNotice("You can add up to 99 of one product.");
      return;
    }

    setPending(actionKey, true);

    try {
      if (next < 1) {
        await removeCartItem(line.id);
        setActionNotice(`${product.name} removed from your cart.`);
      } else {
        await updateCartItem(line.id, next);
      }
      await refreshCart();
    } catch (err) {
      console.error("Cart quantity error:", err);
      setActionNotice(getErrorMessage(err, "Unable to update the quantity."));
    } finally {
      setPending(actionKey, false);
    }
  };

  /* =========================================
     WISHLIST
  ========================================= */

  const handleToggleWishlist = async (product) => {
    const actionKey = `wishlist:${product.id}`;

    if (isPending(actionKey)) return;

    if (!requireCustomerLogin("use the wishlist")) {
      return;
    }

    setPending(actionKey, true);

    const isWishlisted = wishlist.includes(product.id);

    try {
      if (isWishlisted) {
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
      // 409: already in the wishlist (e.g. added in another tab).
      if (!isWishlisted && err?.status === 409) {
        setWishlist((previous) =>
          previous.includes(product.id)
            ? previous
            : [...previous, product.id]
        );
        return;
      }

      // 404 on remove: already gone.
      if (isWishlisted && err?.status === 404) {
        setWishlist((previous) =>
          previous.filter((id) => id !== product.id)
        );
        return;
      }

      console.error("Wishlist update error:", err);

      setActionNotice(
        getErrorMessage(err, "Unable to update wishlist.")
      );
    } finally {
      setPending(actionKey, false);
    }
  };

  /* =========================================
     CART QUANTITY PER PRODUCT
     (a product can appear once per material)
  ========================================= */

  const cartQuantities = useMemo(() => {
    const quantities = new Map();

    cart.forEach((item) => {
      quantities.set(
        item.product_id,
        (quantities.get(item.product_id) || 0) +
          Number(item.quantity || 0)
      );
    });

    return quantities;
  }, [cart]);

  /* =========================================
     CLEAR FILTERS
  ========================================= */

  const clearFilters = () => {
    setSearchInput("");
    updateFilters({ q: "", category: "", sort: "" });
  };

  /* =========================================
     RENDER
  ========================================= */

  const showInitialLoader = (loading || waitingForCategory) && products.length === 0;
  const showResults = !error && !showInitialLoader;

  const resultsSummary =
    pagination.total > 0
      ? `Showing ${products.length} of ${pagination.total} ${
          pagination.total === 1 ? "product" : "products"
        }`
      : "";

  return (
    <>
      <Navbar />

      <main className="shop-page">
        <LoginPrompt
          open={Boolean(loginPrompt)}
          action={loginPrompt}
          onClose={() => setLoginPrompt("")}
          onLogin={() => navigate("/login", { state: { from: location } })}
        />
        {actionNotice && (
          <div
            className="shop-action-notice"
            role="status"
            aria-live="polite"
          >
            {actionNotice}
          </div>
        )}

        {/* PAGE HEADER */}
        <section className="shop-header jp-grid-band">
          <div className="shop-header-inner">
            <nav className="shop-breadcrumb" aria-label="Breadcrumb">
              <Link to="/">Home</Link> <span aria-hidden="true">/</span> <span>Shop</span>
            </nav>
            <h1>The 3D print shop</h1>
            <p>
              Printed to order in our Coimbatore workshop. Browse our ready-made prints and
              functional parts, or upload your own STL for custom manufacturing.
            </p>
            <ul className="shop-header-facts">
              {pagination.total > 0 && <li>{pagination.total} products available</li>}
              <li>Materials: {PRINT_MATERIAL_NAMES}</li>
              <li>GST invoices</li>
              <li>Made in Coimbatore</li>
            </ul>
          </div>
        </section>

        <div className="shop-container">

          {/* FILTERS */}
          <section className="shop-filters" aria-label="Filter products">
            <div className="shop-filters-top">
              <div className="shop-search">
                <SearchIcon />
                <input
                  type="search"
                  placeholder="Search products, categories, materials..."
                  aria-label="Search products"
                  maxLength={100}
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                />
              </div>

              <div className="shop-sort">
                <label htmlFor="sort-products" className="sr-only">Sort by</label>
                <select
                  id="sort-products"
                  value={sort}
                  onChange={(event) =>
                    updateFilters({
                      sort: event.target.value === DEFAULT_SORT ? "" : event.target.value,
                    })
                  }
                >
                  {SORT_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      Sort: {option.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="shop-filters-bottom">
              <div className="shop-chips" role="group" aria-label="Category">
                <button
                  type="button"
                  className={!categoryId ? "active" : ""}
                  aria-pressed={!categoryId}
                  onClick={() => updateFilters({ category: "" })}
                >
                  All products
                </button>
                {categories.map((item) => (
                  <button
                    type="button"
                    key={item.id}
                    className={categoryId === item.id ? "active" : ""}
                    aria-pressed={categoryId === item.id}
                    onClick={() => updateFilters({ category: item.id })}
                  >
                    {item.name}
                  </button>
                ))}
              </div>

              <span className="shop-count" aria-live="polite">
                {loading ? "Updating..." : resultsSummary}
              </span>
            </div>
          </section>

          <p className="shop-bulk-strip">
            <strong>Bulk orders (20+ pieces):</strong> business pricing and GST tax invoices.{" "}
            <Link to="/bulk-order">Ask for a bulk quote</Link>
          </p>

          {/* INITIAL LOADING */}

          {showInitialLoader && (
            <div className="shop-empty" role="status">
              <div className="shop-loader" />
              <p>Loading products...</p>
            </div>
          )}

          {/* INITIAL ERROR */}

          {!loading && error && (
            <div className="shop-empty" role="alert">
              <h3>Unable to load products</h3>

              <p>{error}</p>

              <button
                type="button"
                onClick={loadFirstPage}
              >
                Try Again
              </button>
            </div>
          )}

          {/* PRODUCT RESULTS */}

          <h2 className="sr-only">Products</h2>

          {showResults && (
            <>
              {products.length > 0 ? (
                <section
                  className="products-grid"
                  aria-busy={loading}
                >

                  {/* FIRST CARD: CUSTOM PRINTS */}
                  <Link
                    to="/customize"
                    className="product-card shop-custom-card"
                    aria-label="Customize your own print: upload an STL file for an instant estimate"
                  >
                    <div className="shop-custom-visual" aria-hidden="true">
                      <svg viewBox="0 0 120 120">
                        <path className="cube-top" d="M60 14 102 36 60 58 18 36Z" />
                        <path className="cube-left" d="M18 36 60 58v48L18 84Z" />
                        <path className="cube-right" d="M102 36 60 58v48l42-22Z" />
                        <path className="cube-arrow" d="M60 80V40m-12 12 12-12 12 12" />
                      </svg>
                    </div>

                    <div className="shop-custom-body">
                      <span className="shop-custom-eyebrow">Made to order</span>
                      <h3>Customize your own</h3>
                      <p>
                        Upload your STL, pick material, colour and infill, and
                        see a live 3D preview with an instant estimate.
                      </p>
                      <span className="shop-custom-cta">
                        Start customizing <span aria-hidden="true">→</span>
                      </span>
                    </div>
                  </Link>

                  {products.map(
                    (product, index) => {
                      const isWishlisted =
                        wishlist.includes(product.id);

                      const cartQuantity =
                        cartQuantities.get(product.id) || 0;

                      const isAddingToCart =
                        isPending(`cart:${product.id}`);

                      const isUpdatingWishlist =
                        isPending(`wishlist:${product.id}`);

                      return (
                        <article
                          className="product-card"
                          key={product.id}
                        >

                          {/* IMAGE */}

                          <div className="product-image">

                            {product.discountPercentage > 0 && (
                              <span className="product-discount-badge">
                                {product.discountPercentage}% OFF
                              </span>
                            )}

                            <Link
                              to={`/product/${product.id}`}
                              className="product-image-link"
                              aria-label={`View ${product.name}`}
                            >
                              {product.image ? (
                                <img
                                  src={product.image}
                                  alt={product.name}
                                  loading={
                                    index < 4
                                      ? "eager"
                                      : "lazy"
                                  }
                                  decoding="async"
                                  fetchPriority={
                                    index < 4
                                      ? "high"
                                      : "auto"
                                  }
                                />
                              ) : (
                                <span className="product-image-symbol">
                                  <svg viewBox="0 0 24 24" aria-hidden="true">
                                    <path d="M3 7.5 12 3l9 4.5-9 4.5-9-4.5Z" />
                                    <path d="m3 12 9 4.5 9-4.5" />
                                    <path d="m3 16.5 9 4.5 9-4.5" />
                                  </svg>
                                  <small>Photo coming soon</small>
                                </span>
                              )}
                            </Link>

                            <button
                              type="button"
                              className={`product-wishlist ${
                                isWishlisted ? "active" : ""
                              }`}
                              onClick={() =>
                                handleToggleWishlist(product)
                              }
                              disabled={isUpdatingWishlist}
                              aria-label={
                                isWishlisted
                                  ? `Remove ${product.name} from wishlist`
                                  : `Add ${product.name} to wishlist`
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
                              <h3 className="product-name">
                                {product.name}
                              </h3>
                            </Link>

                            {/* OLD AND NEW PRICE */}

                            <div className="product-price-container">

                              {product.originalPrice !== null && (
                                <span className="product-old-price">
                                  <span className="sr-only">
                                    Original price:
                                  </span>
                                  ₹{formatPrice(
                                    product.originalPrice
                                  )}
                                </span>
                              )}

                              <span className="product-price">
                                ₹{formatPrice(product.price)}
                              </span>

                              {cartQuantity > 0 && (
                                <div
                                  className="product-qty"
                                  role="group"
                                  aria-label={`Quantity of ${product.name} in cart`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => handleChangeQuantity(product, -1)}
                                    disabled={isAddingToCart}
                                    aria-label={
                                      cartLineFor(product.id)?.quantity > 1
                                        ? `Remove one ${product.name}`
                                        : `Remove ${product.name} from cart`
                                    }
                                  >
                                    −
                                  </button>
                                  <span aria-live="polite">{cartQuantity}</span>
                                  <button
                                    type="button"
                                    onClick={() => handleChangeQuantity(product, 1)}
                                    disabled={isAddingToCart}
                                    aria-label={`Add one more ${product.name}`}
                                  >
                                    +
                                  </button>
                                </div>
                              )}

                            </div>

                            {/* ADD TO CART / GO TO CART */}

                            {cartQuantity > 0 ? (
                              <Link to="/cart" className="add-cart-btn added">
                                <CartIcon />
                                <span>Go to cart</span>
                              </Link>
                            ) : (
                              <button
                                type="button"
                                className="add-cart-btn"
                                onClick={() =>
                                  handleAddToCart(product)
                                }
                                disabled={isAddingToCart}
                                aria-label={`Add ${product.name} to cart`}
                              >
                                <CartIcon />

                                <span>
                                  {isAddingToCart ? "Adding…" : "Add to cart"}
                                </span>
                              </button>
                            )}

                          </div>
                        </article>
                      );
                    }
                  )}

                </section>
              ) : (
                !loading && (
                  <div className="shop-empty">
                    <SearchIcon />

                    {hasActiveFilters ? (
                      <>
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
                      </>
                    ) : (
                      <>
                        <h3>No products available yet</h3>

                        <p>
                          New products are coming soon. Please check back later.
                        </p>
                      </>
                    )}
                  </div>
                )
              )}

              {/* INFINITE SCROLL SENTINEL */}

              {hasMore && !loadMoreError && (
                <div
                  ref={sentinelRef}
                  className="shop-load-more"
                  aria-live="polite"
                >
                  {loadingMore
                    ? "Loading more products..."
                    : "Scroll to discover more products"}
                </div>
              )}

              {/* LOAD MORE ERROR */}

              {loadMoreError && (
                <div className="shop-load-more-error" role="alert">
                  <p>{loadMoreError}</p>

                  <button
                    type="button"
                    onClick={loadMore}
                  >
                    Try Again
                  </button>
                </div>
              )}

              {/* END OF PRODUCTS */}

              {!hasMore && !loading && products.length > 0 && (
                <div className="shop-design-band">
                  <div>
                    <h2>Have your own 3D design file?</h2>
                    <p>Get an instant price in seconds with our 3D print customizer.</p>
                  </div>
                  <Link to="/customize" className="shop-design-button">
                    Price your print now <span aria-hidden="true">→</span>
                  </Link>
                </div>
              )}

            </>
          )}

        </div>
      </main>

      <Footer />
    </>
  );
}
