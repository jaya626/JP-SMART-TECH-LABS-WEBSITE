import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";

import Navbar from "../components/layout/Navbar";
import Footer from "../components/layout/Footer";
import SmartImage from "../components/common/SmartImage";

import { useProduct } from "../queries/catalog";
import { getApiErrorMessage, getAuthSession, isSignedIn } from "../services/api";
import {
  addCartItem,
  addCustomCartItem,
  getCart,
  removeCartItem,
  updateCartItem,
} from "../services/cartService";
import {
  addWishlistItem,
  getWishlist,
  removeWishlistItem,
} from "../services/wishlistService";
import useShopCountsStore from "../store/shopCountsStore";
import ProductReviews from "../components/shop/ProductReviews";

import "../styles/product-details.css";
import RelatedProducts from "../components/product/RelatedProducts";
import LoginPrompt from "../components/common/LoginPrompt";
import PersonalizeForm from "../components/product/PersonalizeForm";
import { missingDetails, requiredFields } from "../utils/customization";
import { formatRupeeAmount } from "../utils/money";
import { lineLimit, stockMessage, stockOf } from "../utils/stock";
import { productSchema } from "../utils/productSchema";
import { isTotalTooLarge, TOTAL_UPLOAD_MESSAGE } from "../utils/uploadLimits";
import useNoIndex from "../hooks/useNoIndex";

const tabs = [
  "Description",
  "Specification",
  "Warranty",
  "Reviews",
];

const NOTICE_DURATION_MS = 3500;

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

function ShareIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="18" cy="5" r="3" />
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="19" r="3" />
      <path d="m8.7 10.7 6.6-4.4M8.7 13.3l6.6 4.4" />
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

/* =========================================
   PRODUCT HELPERS
========================================= */

const formatRupees = (paise) =>
  `₹${formatRupeeAmount(Number(paise || 0) / 100)}`;

const normalizeProduct = (product) => {
  const salePaise = product.sale_price_paise;
  const basePaise = Number(product.base_price_paise ?? 0);

  // The API returns images sorted with the primary image first.
  const images = (product.product_images || []).filter(
    (image) => image.image_url
  );

  // Materials the customer can choose (inactive ones are hidden).
  const materials = (product.product_materials || [])
    .filter((item) => item.is_active !== false && item.materials)
    .map((item) => ({
      id: item.material_id || item.materials.id,
      name: item.materials.name || "Material",
      additionalPaise: Number(item.additional_price_paise || 0),
    }));

  return {
    ...product,
    category: product.categories?.name || "Uncategorized",
    pricePaise: salePaise != null ? Number(salePaise) : basePaise,
    originalPaise: salePaise != null ? basePaise : null,
    images,
    materials,
  };
};

/* =========================================
   PRODUCT DETAILS PAGE
========================================= */

export default function ProductDetailsPage() {
  const { productId, id } = useParams();
  const currentProductId = productId ?? id;

  const navigate = useNavigate();
  const location = useLocation();

  const session = getAuthSession();
  const isCustomer = Boolean(
    isSignedIn(session) && session?.profile?.role === "customer"
  );
  // Signed-out visitors can use a guest cart (merged into their account
  // when they sign in); the wishlist still needs an account.
  const isGuest = !isSignedIn(session);

  /* ---------------------------------------
     API STATES
  --------------------------------------- */


  const [cartItems, setCartItems] = useState([]);
  const [isWishlisted, setIsWishlisted] = useState(false);

  /* ---------------------------------------
     PAGE STATES
  --------------------------------------- */

  // ?review=1 (from My Orders) opens the Reviews tab with the review form.
  const wantsReview = new URLSearchParams(location.search).get("review") === "1";
  const [activeTab, setActiveTab] = useState(wantsReview ? "Reviews" : "Description");
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [selectedMaterialId, setSelectedMaterialId] = useState(null);
  const [pendingAction, setPendingAction] = useState("");
  // How many to add when the product is not in the cart yet.
  const [addQuantity, setAddQuantity] = useState(1);
  const [notice, setNotice] = useState("");
  // Personalised products: the customer's text and files, by field id.
  const [details, setDetails] = useState({});
  const [detailErrors, setDetailErrors] = useState({});
  const [uploadProgress, setUploadProgress] = useState(0);
  const personalizeRef = useRef(null);

  // Action name shown in the "Log in to ..." pop-up for signed-out visitors.
  const [loginPrompt, setLoginPrompt] = useState("");

  /* ---------------------------------------
     FETCH PRODUCT DETAILS
  --------------------------------------- */

  // Cached per product: opening it again (Back, related products) shows
  // it at once and refreshes it quietly.
  // From the shop, the list's name, price and photo show while the rest loads.
  const productQuery = useProduct(currentProductId);
  const productResponse = productQuery.data;
  const product = useMemo(
    () =>
      productResponse?.success && productResponse?.data
        ? normalizeProduct(productResponse.data)
        : null,
    [productResponse]
  );
  const loading = Boolean(currentProductId) && productQuery.isPending;
  let error = "";
  if (!currentProductId) {
    error = "Product ID is missing.";
  } else if (productQuery.isError) {
    const err = productQuery.error;
    error =
      err?.status === 400 || err?.status === 404
        ? "This product does not exist or is no longer available."
        : getApiErrorMessage(err, "Unable to load product details.");
  } else if (productResponse && !product) {
    error = productResponse.message || "Product not found.";
  }
  const { refetch: reloadProduct } = productQuery;
  useNoIndex(!currentProductId || [400, 404].includes(productQuery.error?.status));

  // A different product: start on its first photo and first material.
  const productIdShown = product?.id;
  const firstMaterialId = product?.materials?.[0]?.id ?? null;
  useEffect(() => {
    setActiveImageIndex(0);
    setSelectedMaterialId(firstMaterialId);
  }, [productIdShown, firstMaterialId]);

  useEffect(() => {
    setDetails({});
    setDetailErrors({});
  }, [productIdShown]);

  useEffect(() => {
    if (product?.name) {
      document.title = `${product.name} | JP Smart Tech Labs`;
    }
  }, [product?.name]);

  /* ---------------------------------------
     CUSTOMER CART AND WISHLIST (SERVER)
  --------------------------------------- */

  const applyCart = useCallback((cart) => {
    setCartItems(Array.isArray(cart?.items) ? cart.items : []);
    useShopCountsStore.getState().setCartFromResponse(cart);
  }, []);

  useEffect(() => {
    if (isGuest && currentProductId) {
      let isMounted = true;
      setIsWishlisted(false);
      getCart()
        .then((cart) => isMounted && applyCart(cart))
        .catch(() => isMounted && setCartItems([]));
      return () => {
        isMounted = false;
      };
    }

    if (!isCustomer || !currentProductId) {
      setCartItems([]);
      setIsWishlisted(false);
      return undefined;
    }

    let isMounted = true;

    Promise.allSettled([getCart(), getWishlist()]).then(([cart, wishlist]) => {
      if (!isMounted) return;

      if (cart.status === "fulfilled") applyCart(cart.value);

      if (wishlist.status === "fulfilled") {
        setIsWishlisted(
          (wishlist.value?.items || []).some(
            (item) => item.product_id === currentProductId
          )
        );
      }
    });

    return () => {
      isMounted = false;
    };
  }, [isCustomer, isGuest, currentProductId, applyCart]);

  /* ---------------------------------------
     NOTICES AND TIMERS
  --------------------------------------- */

  useEffect(() => {
    if (!notice) return undefined;

    const timer = window.setTimeout(() => setNotice(""), NOTICE_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [notice]);


  const requireCustomerLogin = (action) => {
    if (isCustomer) return true;

    if (isSignedIn(session)) {
      setNotice(`Please use a customer account to ${action}.`);
      return false;
    }

    // Signed out: ask first, and only go to the login page if they choose to.
    setLoginPrompt(action);
    return false;
  };

  /* ---------------------------------------
     SELECTED CONFIGURATION
  --------------------------------------- */

  const selectedMaterial = useMemo(
    () =>
      product?.materials.find((material) => material.id === selectedMaterialId) ||
      null,
    [product, selectedMaterialId]
  );

  const unitPricePaise =
    (product?.pricePaise || 0) + (selectedMaterial?.additionalPaise || 0);

  // What the customer must provide before this product goes in the cart.
  const customFields = requiredFields(product);
  const isPersonalized = customFields.length > 0;

  // The cart holds one line per product + material combination. Personalised
  // products are different: every photo or text is its own line.
  const cartLine = useMemo(
    () =>
      isPersonalized
        ? null
        : cartItems.find(
            (item) =>
              item.product_id === currentProductId &&
              (item.material_id ?? null) === (selectedMaterialId ?? null) &&
              !item.customization?.items
          ) || null,
    [cartItems, currentProductId, selectedMaterialId, isPersonalized]
  );

  const personalizedInCart = isPersonalized
    ? cartItems
        .filter((item) => item.product_id === currentProductId)
        .reduce((total, item) => total + Number(item.quantity || 0), 0)
    : 0;

  const cartQuantity = cartLine?.quantity || 0;

  // Limited stock (null when the product is made to order without a limit).
  const stock = stockOf(product?.available_quantity);
  const inCart = cartItems
    .filter((item) => item.product_id === currentProductId)
    .reduce((total, item) => total + Number(item.quantity || 0), 0);
  const maxQuantity = lineLimit(stock, inCart - cartQuantity);
  const wantedQuantity = Math.max(1, Math.min(addQuantity, maxQuantity));
  const soldOut = maxQuantity === 0;
  const stockNote = stockMessage(stock);
  // Nothing can be bought until materials and stock are known.
  const isBusy = Boolean(pendingAction) || productQuery.isPlaceholderData;

  /* ---------------------------------------
     SHARE PRODUCT
  --------------------------------------- */

  const handleShare = async () => {
    const shareUrl = window.location.href;

    try {
      if (navigator.share) {
        await navigator.share({
          title: product.name,
          text: `Check out ${product.name} at JP Smart Tech Labs!`,
          url: shareUrl,
        });
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        setNotice("Product link copied to your clipboard.");
      } else {
        window.prompt("Copy this product link:", shareUrl);
      }
    } catch (shareError) {
      if (shareError?.name !== "AbortError") {
        setNotice("Unable to share this product.");
      }
    }
  };

  /* ---------------------------------------
     CART ACTIONS
  --------------------------------------- */

  const runCartAction = async (key, action, successNotice) => {
    if (isBusy) return false;

    setPendingAction(key);

    try {
      await action();
      applyCart(await getCart());
      if (successNotice) setNotice(successNotice);
      return true;
    } catch (err) {
      console.error("Cart action error:", err);
      setNotice(getApiErrorMessage(err, "Unable to update your cart."));
      return false;
    } finally {
      setPendingAction("");
    }
  };

  const setDetail = (fieldId, value) => {
    setDetails((current) => ({ ...current, [fieldId]: value }));
    setDetailErrors((current) => ({ ...current, [fieldId]: "" }));
  };

  const setDetailError = (fieldId, message) =>
    setDetailErrors((current) => ({ ...current, [fieldId]: message }));

  // Resolves to true once the personalised product is in the cart.
  const addPersonalized = async (key) => {
    const missing = missingDetails(customFields, details);

    if (Object.keys(missing).length > 0) {
      setDetailErrors(missing);
      const first = customFields.find((field) => missing[field.id]);
      const input = document.getElementById(`personalize-${first.id}`);
      input?.focus({ preventScroll: true });
      personalizeRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      return false;
    }

    if (isTotalTooLarge(customFields.map((field) => details[field.id]).filter((value) => value?.size))) {
      setNotice(TOTAL_UPLOAD_MESSAGE);
      return false;
    }

    setUploadProgress(0);
    const added = await runCartAction(
      key,
      () =>
        addCustomCartItem(
          {
            productId: product.id,
            materialId: selectedMaterialId,
            quantity: wantedQuantity,
            // Only what is asked for now (the seller may have changed the list).
            values: Object.fromEntries(customFields.map((field) => [field.id, details[field.id]])),
          },
          setUploadProgress
        ),
      `${product.name} added to your cart with your details.`
    );

    if (added) {
      setDetails({});
      setDetailErrors({});
      setAddQuantity(1);
    }
    return added;
  };

  const handleAddToCart = () => {
    if (!product) return;

    if (isPersonalized) {
      if (requireCustomerLogin("personalise this product")) addPersonalized("cart");
      return;
    }

    if (!isGuest && !requireCustomerLogin("add products to your cart")) return;

    runCartAction(
      "cart",
      () =>
        addCartItem({
          productId: product.id,
          materialId: selectedMaterialId,
          quantity: wantedQuantity,
        }),
      `${product.name} added to your cart.`
    );
  };

  const increaseQuantity = () => {
    if (!cartLine || cartQuantity >= maxQuantity) return;

    runCartAction("cart", () =>
      updateCartItem(cartLine.id, cartQuantity + 1)
    );
  };

  const decreaseQuantity = () => {
    if (!cartLine) return;

    runCartAction("cart", () =>
      cartQuantity <= 1
        ? removeCartItem(cartLine.id)
        : updateCartItem(cartLine.id, cartQuantity - 1)
    );
  };

  /* ---------------------------------------
     BUY NOW: ensure it is in the cart, then go to the cart
  --------------------------------------- */

  const handleBuyNow = async () => {
    if (!product) return;

    if (isPersonalized) {
      if (requireCustomerLogin("personalise this product") && (await addPersonalized("buy"))) {
        navigate("/cart");
      }
      return;
    }

    if (!isGuest && !requireCustomerLogin("buy this product")) return;

    if (cartLine) {
      navigate("/cart");
      return;
    }

    const added = await runCartAction("buy", () =>
      addCartItem({
        productId: product.id,
        materialId: selectedMaterialId,
        quantity: wantedQuantity,
      })
    );

    if (added) navigate("/cart");
  };

  /* ---------------------------------------
     WISHLIST
  --------------------------------------- */

  const handleToggleWishlist = async () => {
    if (!product || isBusy || !requireCustomerLogin("use the wishlist")) return;

    setPendingAction("wishlist");

    const counts = useShopCountsStore.getState();

    try {
      if (isWishlisted) {
        await removeWishlistItem(product.id);
        setIsWishlisted(false);
        counts.setWishlistCount(Math.max(0, counts.wishlistCount - 1));
        setNotice(`${product.name} removed from your wishlist.`);
      } else {
        await addWishlistItem(product.id);
        setIsWishlisted(true);
        counts.setWishlistCount(counts.wishlistCount + 1);
        setNotice(`${product.name} added to your wishlist.`);
      }
    } catch (err) {
      // Already in / already removed (e.g. changed in another tab).
      if (!isWishlisted && err?.status === 409) {
        setIsWishlisted(true);
      } else if (isWishlisted && err?.status === 404) {
        setIsWishlisted(false);
      } else {
        console.error("Wishlist update error:", err);
        setNotice(getApiErrorMessage(err, "Unable to update your wishlist."));
      }
    } finally {
      setPendingAction("");
    }
  };

  /* ---------------------------------------
     PRODUCT SPECIFICATIONS
  --------------------------------------- */

  const specifications = useMemo(() => {
    if (!product) return {};

    const details = {};

    if (product.sku) {
      details["Product ID"] = product.sku;
    }

    if (product.weight_grams != null) {
      details["Weight"] = `${product.weight_grams} grams`;
    }

    if (product.length_mm != null) {
      details["Length"] = `${product.length_mm} mm`;
    }

    if (product.width_mm != null) {
      details["Width"] = `${product.width_mm} mm`;
    }

    if (product.height_mm != null) {
      details["Height"] = `${product.height_mm} mm`;
    }

    if (product.materials.length > 0) {
      details["Available Materials"] = product.materials
        .map((material) => material.name)
        .join(", ");
    }

    if (product.color) {
      details["Colour"] = product.color;
    }

    if (product.is_customizable != null) {
      details["Customization"] = product.is_customizable
        ? "Available"
        : "Not available";
    }

    // Seller-entered specifications (name/value pairs) come last.
    if (Array.isArray(product.specifications)) {
      product.specifications.forEach((item) => {
        if (item?.label && item?.value) details[item.label] = item.value;
      });
    }

    return details;
  }, [product]);

  /* ---------------------------------------
     TAB CONTENT
  --------------------------------------- */

  const renderTabContent = () => {
    switch (activeTab) {
      case "Description":
        return (
          <div>
            <h3>About this Product</h3>

            <p>
              {product.description ||
                product.short_description ||
                "Product description is not available yet."}
            </p>

            {product.materials.length > 0 && (
              <>
                <h3>Materials</h3>

                {product.materials.map((material) => (
                  <p key={material.id}>
                    {material.name}
                    {material.additionalPaise > 0 &&
                      ` (+${formatRupees(material.additionalPaise)})`}
                  </p>
                ))}
              </>
            )}
          </div>
        );

      case "Specification":
        return (
          <div>
            <h3>Technical Specifications</h3>

            {Object.keys(specifications).length > 0 ? (
              <div className="specification-table">
                {Object.entries(specifications).map(([label, value]) => (
                  <div className="specification-row" key={label}>
                    <span>{label}</span>
                    <strong>{value}</strong>
                  </div>
                ))}
              </div>
            ) : (
              <p>Specifications will be updated soon.</p>
            )}
          </div>
        );

      case "Warranty":
        return (
          <div>
            <h3>Warranty Information</h3>

            {product.warranty?.duration || product.warranty?.coverage || product.warranty?.terms ? (
              <>
                <div className="warranty-highlight">
                  <span className="warranty-icon" aria-hidden="true">✓</span>

                  <div>
                    <strong>{product.warranty.duration || "Warranty included"}</strong>
                    <p>{product.warranty.coverage || "Warranty period"}</p>
                  </div>
                </div>

                <div className="warranty-details">
                  {product.warranty.terms && (
                    <p style={{ whiteSpace: "pre-line" }}>{product.warranty.terms}</p>
                  )}
                  <p>
                    For warranty claims, please{" "}
                    <Link to="/contact">contact JP SMART TECH LABS</Link>.
                  </p>
                </div>
              </>
            ) : (
              <>
                <div className="warranty-highlight">
                  <span className="warranty-icon" aria-hidden="true">✓</span>

                  <div>
                    <strong>Warranty information unavailable</strong>
                    <p>Warranty period</p>
                  </div>
                </div>

                <div className="warranty-details">
                  <p>
                    Please <Link to="/contact">contact JP SMART TECH LABS</Link> for
                    warranty information about this product.
                  </p>
                </div>
              </>
            )}
          </div>
        );

      case "Reviews":
        return <ProductReviews productId={product.id} openForm={wantsReview} />;

      default:
        return null;
    }
  };

  /* =======================================
     LOADING STATE
  ======================================= */

  if (loading) {
    return (
      <>
        <Navbar />

        <main className="product-not-found" aria-busy="true">
          <h1>Loading Product...</h1>
          <p>Please wait while we retrieve the product details.</p>
        </main>

        <Footer />
      </>
    );
  }

  /* =======================================
     ERROR / NOT FOUND STATE
  ======================================= */

  if (error || !product) {
    const isNotFound = error.startsWith("This product does not exist");

    return (
      <>
        <Navbar />

        <main className="product-not-found">
          <h1>{isNotFound ? "Product Not Found" : "Unable to Load Product"}</h1>

          <p>{error || "The product you're looking for does not exist."}</p>

          {!isNotFound && (
            <button
              type="button"
              className="details-retry-btn"
              onClick={() => reloadProduct()}
            >
              Try Again
            </button>
          )}

          <Link to="/shop">Back to Shop</Link>
        </main>

        <Footer />
      </>
    );
  }

  /* =======================================
     MAIN RENDER
  ======================================= */

  const activeImage = product.images[activeImageIndex] || product.images[0];

  return (
    <>
      <Navbar />

      {/* Name, price and stock for search results */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(
            productSchema(product, { pricePaise: unitPricePaise, stock })
          ).replace(/</g, "\\u003c"),
        }}
      />

      <main className="product-details-page">
        <div className="product-details-container">

          {/* BREADCRUMB */}

          <div className="product-details-topbar">
            <nav className="product-breadcrumb" aria-label="Breadcrumb">
              <Link to="/">Home</Link>
              <span aria-hidden="true">/</span>
              <Link to="/shop">Shop</Link>
              <span aria-hidden="true">/</span>
              <span aria-current="page">{product.name}</span>
            </nav>
          </div>

          {notice && (
            <p className="details-notice" role="status" aria-live="polite">
              {notice}
            </p>
          )}

          {/* PRODUCT LAYOUT */}

          <section className="product-details-layout">

            {/* PRODUCT IMAGE */}

            <div className="product-details-image">
              {activeImage ? (
                <div className="details-main-image">
                  <SmartImage
                    src={activeImage.image_url}
                    sizes="(max-width: 900px) 100vw, 640px"
                    fetchPriority="high"
                    alt={activeImage.alt_text || product.name}
                  />
                </div>
              ) : (
                <div className="details-main-image details-main-placeholder">
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M3 7.5 12 3l9 4.5-9 4.5-9-4.5Z" />
                    <path d="m3 12 9 4.5 9-4.5" />
                    <path d="m3 16.5 9 4.5 9-4.5" />
                  </svg>
                  <small>Photo coming soon</small>
                </div>
              )}

              {product.images.length > 1 && (
                <div className="details-thumbnails" aria-label="Product images">
                  {product.images.map((image, index) => (
                    <button
                      key={image.id || index}
                      type="button"
                      className={index === activeImageIndex ? "active" : ""}
                      onClick={() => setActiveImageIndex(index)}
                      aria-label={`Show image ${index + 1} of ${product.images.length}`}
                      aria-pressed={index === activeImageIndex}
                    >
                      <SmartImage src={image.image_url} sizes="90px" />
                    </button>
                  ))}
                </div>
              )}

              {/* WISHLIST AND SHARE */}

              <div className="product-image-actions">
                <button
                  type="button"
                  className={`details-icon-btn wishlist-detail-btn ${
                    isWishlisted ? "active" : ""
                  }`}
                  onClick={handleToggleWishlist}
                  disabled={pendingAction === "wishlist"}
                  aria-label={
                    isWishlisted ? "Remove from wishlist" : "Add to wishlist"
                  }
                  aria-pressed={isWishlisted}
                  title="Wishlist"
                >
                  <HeartIcon filled={isWishlisted} />
                </button>

                <button
                  type="button"
                  className="details-icon-btn"
                  onClick={handleShare}
                  aria-label="Share product"
                  title="Share Product"
                >
                  <ShareIcon />
                </button>
              </div>
            </div>

            {/* PRODUCT INFORMATION */}

            <div className="product-information">

              <span className="details-category">{product.category}</span>

              <h1>{product.name}</h1>

              <p className="details-price">
                {formatRupees(unitPricePaise)}

                {product.originalPaise != null && (
                  <span className="details-original-price">
                    <span className="sr-only">Original price: </span>
                    {formatRupees(
                      product.originalPaise + (selectedMaterial?.additionalPaise || 0)
                    )}
                  </span>
                )}

                {product.originalPaise > product.pricePaise && (
                  <span className="details-off-chip">
                    {Math.round((1 - product.pricePaise / product.originalPaise) * 100)}% OFF
                  </span>
                )}
              </p>
              <p className="details-tax-note">Price includes all taxes</p>

              <p className="details-description">
                {product.short_description ||
                  product.description ||
                  "Product description is not available."}
              </p>

              {/* MATERIAL */}

              {product.materials.length > 0 && (
                <div className="details-material">
                  <span className="details-material-label" id="details-material-label">Material:</span>

                  {product.materials.length === 1 ? (
                    <span className="details-material-name">{product.materials[0].name}</span>
                  ) : (
                    // Several materials: plain words, and the chosen one is marked.
                    <div className="details-material-options" role="group" aria-labelledby="details-material-label">
                      {product.materials.map((material) => (
                        <button
                          key={material.id}
                          type="button"
                          aria-pressed={material.id === selectedMaterialId}
                          onClick={() => setSelectedMaterialId(material.id)}
                          disabled={isBusy}
                        >
                          {material.name}
                          {material.additionalPaise > 0 && ` (+${formatRupees(material.additionalPaise)})`}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* PERSONALISATION */}

              {isPersonalized && (
                <div ref={personalizeRef}>
                  {isGuest ? (
                    <div className="personalize-form">
                      <p className="personalize-intro">
                        This product is made with your own details:{" "}
                        {customFields.map((field) => field.label).join(", ")}. Sign in to add them;
                        your files stay private to you and our team.
                      </p>
                      <button
                        type="button"
                        className="personalize-upload"
                        onClick={() => requireCustomerLogin("personalise this product")}
                      >
                        Sign in to personalise
                      </button>
                    </div>
                  ) : (
                    <PersonalizeForm
                      fields={customFields}
                      values={details}
                      errors={detailErrors}
                      disabled={isBusy}
                      onChange={setDetail}
                      onError={setDetailError}
                    />
                  )}

                  {personalizedInCart > 0 && (
                    <p className="personalize-note">
                      {personalizedInCart} already in <Link to="/cart">your cart</Link>. Add another
                      with different details any time.
                    </p>
                  )}
                </div>
              )}

              {/* AVAILABILITY */}

              {stockNote && (
                <div className={`details-stock${stock === 0 ? " is-out" : " is-low"}`}>
                  <span className="stock-dot" />
                  {stockNote}
                </div>
              )}

              {/* PURCHASE ACTIONS */}

              <div className="product-purchase-actions">

                {cartQuantity === 0 ? (
                  <>
                    <div className="details-quantity-control is-picker" role="group" aria-label="Quantity">
                      <button
                        type="button"
                        onClick={() => setAddQuantity(Math.max(1, wantedQuantity - 1))}
                        disabled={isBusy || wantedQuantity <= 1}
                        aria-label="Decrease quantity"
                      >
                        −
                      </button>

                      <span aria-live="polite">
                        <span className="sr-only">Quantity: </span>
                        {wantedQuantity}
                      </span>

                      <button
                        type="button"
                        onClick={() => setAddQuantity(wantedQuantity + 1)}
                        disabled={isBusy || wantedQuantity >= maxQuantity}
                        aria-label="Increase quantity"
                      >
                        +
                      </button>
                    </div>

                    <button
                      type="button"
                      className="details-add-cart"
                      onClick={handleAddToCart}
                      disabled={isBusy || soldOut}
                    >
                      <CartIcon />
                      {pendingAction === "cart"
                        ? isPersonalized && uploadProgress > 0 && uploadProgress < 100
                          ? `Uploading ${uploadProgress}%`
                          : "Adding…"
                        : soldOut
                          ? stock === 0 ? "Out of stock" : "All in your cart"
                          : "Add to cart"}
                    </button>
                  </>
                ) : (
                  <div
                    className="details-quantity-control"
                    aria-busy={pendingAction === "cart"}
                  >
                    <button
                      type="button"
                      onClick={decreaseQuantity}
                      disabled={isBusy}
                      aria-label={
                        cartQuantity <= 1 ? "Remove from cart" : "Decrease quantity"
                      }
                    >
                      −
                    </button>

                    <span aria-live="polite">
                      <span className="sr-only">Quantity in cart: </span>
                      {cartQuantity}
                    </span>

                    <button
                      type="button"
                      onClick={increaseQuantity}
                      disabled={isBusy || cartQuantity >= maxQuantity}
                      aria-label="Increase quantity"
                    >
                      +
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  className="details-buy-now"
                  onClick={handleBuyNow}
                  disabled={isBusy || (soldOut && !cartLine)}
                >
                  {pendingAction === "buy"
                    ? isPersonalized && uploadProgress > 0 && uploadProgress < 100
                      ? `Uploading ${uploadProgress}%`
                      : "Please wait…"
                    : "Buy now"}
                </button>

              </div>

              <Link to={`/bulk-order?product=${product.id}`} className="details-bulk-link">
                Need 20 or more? Get bulk pricing →
              </Link>
            </div>
          </section>

          {/* PRODUCT INFORMATION TABS */}

          <section className="product-tabs-card">
            <h2 className="sr-only">Product information</h2>
            <div
              className="product-tabs-navigation"
              role="tablist"
              aria-label="Product information"
            >
              {tabs.map((tab) => (
                <button
                  key={tab}
                  id={`product-tab-${tab}`}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab}
                  aria-controls="product-tab-panel"
                  className={activeTab === tab ? "active" : ""}
                  onClick={() => setActiveTab(tab)}
                >
                  {tab}
                </button>
              ))}
            </div>

            <div
              id="product-tab-panel"
              className="product-tabs-content"
              role="tabpanel"
              aria-labelledby={`product-tab-${activeTab}`}
            >
              {renderTabContent()}
            </div>
          </section>

          <RelatedProducts productId={product.id} categoryId={product.category_id} />

          {/* CONTINUE SHOPPING */}

          <div className="back-to-shop">
            <Link to="/shop">← Continue shopping</Link>
          </div>

        </div>
      </main>

      <LoginPrompt
        open={Boolean(loginPrompt)}
        action={loginPrompt}
        onClose={() => setLoginPrompt("")}
        onLogin={() => navigate("/login", { state: { from: location } })}
      />

      <Footer />
    </>
  );
}
