
import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";

import Navbar from "../components/layout/Navbar";
import Footer from "../components/layout/Footer";

import { getProductById } from "../services/productService";

import useCartStore from "../store/cartStore";
import useWishlistStore from "../store/wishlistStore";

import "../styles/product-details.css";

const tabs = [
  "Description",
  "Specification",
  "Warranty",
  "Reviews",
];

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

const getProductImage = (product) => {
  const images = product?.product_images || [];

  const primaryImage =
    images.find((image) => image.is_primary) || images[0];

  return (
    primaryImage?.public_url ||
    primaryImage?.image_url ||
    primaryImage?.url ||
    product?.image_url ||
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
   PRODUCT DETAILS PAGE
========================================= */

export default function ProductDetailsPage() {
  const { productId, id } = useParams();
  const currentProductId = productId ?? id;

  /* ---------------------------------------
     API STATES
  --------------------------------------- */

  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  /* ---------------------------------------
     PAGE STATES
  --------------------------------------- */

  const [activeTab, setActiveTab] = useState("Description");

  /* ---------------------------------------
     CART STORE
  --------------------------------------- */

  const cartItems = useCartStore(
    (state) => state.items
  );

  const addToCart = useCartStore(
    (state) => state.addToCart
  );

  const updateQuantity = useCartStore(
    (state) => state.updateQuantity
  );

  const cartQuantity = useMemo(() => {
    return (
      cartItems.find(
        (item) => item.id === currentProductId
      )?.quantity || 0
    );
  }, [cartItems, currentProductId]);

  /* ---------------------------------------
     WISHLIST STORE
  --------------------------------------- */

  const wishlist = useWishlistStore(
    (state) => state.items
  );

  const toggleWishlist = useWishlistStore(
    (state) => state.toggleWishlist
  );

  const isWishlisted = wishlist.includes(currentProductId);

  /* ---------------------------------------
     FETCH PRODUCT DETAILS
  --------------------------------------- */

  useEffect(() => {
    let isMounted = true;

    const loadProduct = async () => {
      try {
        setLoading(true);
        setError("");
        setProduct(null);

        if (!currentProductId) {
          throw new Error("Product ID is missing.");
        }

        const response = await getProductById(
          currentProductId
        );

        if (!response?.success || !response?.data) {
          throw new Error(
            response?.message || "Product not found."
          );
        }

        if (isMounted) {
          setProduct(normalizeProduct(response.data));
        }
      } catch (err) {
        console.error("Product details API error:", err);

        if (isMounted) {
          setError(
            err.response?.data?.message ||
              err.message ||
              "Unable to load product details."
          );
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    loadProduct();

    return () => {
      isMounted = false;
    };
  }, [currentProductId]);

  /* ---------------------------------------
     SHARE PRODUCT
  --------------------------------------- */

  const handleShare = async () => {
    const shareUrl = window.location.href;

    const shareData = {
      title: product.name,
      text: `Check out ${product.name} at JP Smart Tech Labs!`,
      url: shareUrl,
    };

    try {
      if (navigator.share) {
        await navigator.share(shareData);
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        alert("Product link copied successfully!");
      } else {
        window.prompt("Copy this product link:", shareUrl);
      }
    } catch (error) {
      if (error.name !== "AbortError") {
        alert("Unable to share this product.");
      }
    }
  };

  /* ---------------------------------------
     CART ACTIONS
  --------------------------------------- */

  const handleAddToCart = () => {
    if (!product) return;

    addToCart(product);
  };

  const increaseQuantity = () => {
    if (!product) return;

    addToCart(product);
  };

  const decreaseQuantity = () => {
    if (!product || cartQuantity <= 0) return;

    updateQuantity(
      product.id,
      cartQuantity - 1
    );
  };

  /* ---------------------------------------
     BUY NOW
  --------------------------------------- */

  const handleBuyNow = () => {
    if (!product) return;

    if (cartQuantity === 0) {
      addToCart(product);
    }

    alert(
      "Product added to your cart. Checkout integration will be connected in the next stage."
    );
  };

  /* ---------------------------------------
     PRODUCT SPECIFICATIONS
  --------------------------------------- */

  const specifications = useMemo(() => {
    if (!product) return {};

    const details = {};

    if (product.sku) {
      details["SKU"] = product.sku;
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

    if (product.is_customizable != null) {
      details["Customization"] = product.is_customizable
        ? "Available"
        : "Not available";
    }

    if (product.is_featured != null) {
      details["Featured Product"] = product.is_featured
        ? "Yes"
        : "No";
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

            {product.short_description &&
              product.description && (
                <p>{product.short_description}</p>
              )}

            {product.product_materials?.length > 0 && (
              <>
                <h3>Materials</h3>

                {product.product_materials.map(
                  (material, index) => (
                    <p key={material.id || index}>
                      {material.materials?.name ||
                        material.name ||
                        material.material_name ||
                        "Material information"}
                    </p>
                  )
                )}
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
                {Object.entries(specifications).map(
                  ([label, value]) => (
                    <div
                      className="specification-row"
                      key={label}
                    >
                      <span>{label}</span>
                      <strong>{value}</strong>
                    </div>
                  )
                )}
              </div>
            ) : (
              <p>
                Specifications will be updated soon.
              </p>
            )}
          </div>
        );

      case "Warranty":
        return (
          <div>
            <h3>Warranty Information</h3>

            <div className="warranty-highlight">
              <span className="warranty-icon">Γ£ô</span>

              <div>
                <strong>Warranty information unavailable</strong>
                <p>Warranty period</p>
              </div>
            </div>

            <div className="warranty-details">
              <p>
                Please contact JP SMART TECH LABS for
                warranty information about this product.
              </p>
            </div>
          </div>
        );

      case "Reviews":
        return (
          <div>
            <h3>Customer Reviews</h3>

            <div className="no-reviews">
              <span>Γÿå</span>
              <h4>No Reviews Yet</h4>

              <p>
                Customer reviews are not available yet.
                Be the first to share your experience once
                reviews are enabled.
              </p>
            </div>
          </div>
        );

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

        <main className="product-not-found">
          <h2>Loading Product...</h2>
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
    return (
      <>
        <Navbar />

        <main className="product-not-found">
          <h2>Product Not Found</h2>

          <p>
            {error ||
              "The product you're looking for does not exist."}
          </p>

          <Link to="/shop">
            Back to Shop
          </Link>
        </main>

        <Footer />
      </>
    );
  }

  /* =======================================
     MAIN RENDER
  ======================================= */

  return (
    <>
      <Navbar />

      <main className="product-details-page">
        <div className="product-details-container">

          {/* BREADCRUMB */}

          <div className="product-details-topbar">
            <nav className="product-breadcrumb">
              <Link to="/">Home</Link>
              <span>/</span>
              <Link to="/shop">Shop</Link>
              <span>/</span>
              <span>{product.name}</span>
            </nav>
          </div>

          {/* PRODUCT LAYOUT */}

          <section className="product-details-layout">

            {/* PRODUCT IMAGE */}

            <div className="product-details-image">
              {product.image ? (
                <img
                  src={product.image}
                  alt={product.name}
                  style={{
                    width: "100%",
                    height: "100%",
                    maxHeight: "430px",
                    objectFit: "contain",
                    padding: "25px",
                  }}
                />
              ) : (
                <span className="product-image-number">
                  {product.name
                    .split(" ")
                    .map((word) => word[0])
                    .join("")
                    .slice(0, 3)
                    .toUpperCase()}
                </span>
              )}

              {/* WISHLIST AND SHARE */}

              <div className="product-image-actions">
                <button
                  type="button"
                  className={`details-icon-btn wishlist-detail-btn ${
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

              <span className="details-category">
                {product.category}
              </span>

              <h1>{product.name}</h1>

              <p className="details-price">
                Γé╣
                {product.price.toLocaleString("en-IN", {
                  maximumFractionDigits: 2,
                })}
              </p>

              <p className="details-description">
                {product.short_description ||
                  product.description ||
                  "Product description is not available."}
              </p>

              {/* AVAILABILITY */}

              <div className="details-stock">
                <span className="stock-dot" />
                Availability on request
              </div>

              {/* PURCHASE ACTIONS */}

              <div className="product-purchase-actions">

                {cartQuantity === 0 ? (
                  <button
                    type="button"
                    className="details-add-cart"
                    onClick={handleAddToCart}
                  >
                    <CartIcon />
                    Add to Cart
                  </button>
                ) : (
                  <div className="details-quantity-control">
                    <button
                      type="button"
                      onClick={decreaseQuantity}
                      aria-label="Decrease quantity"
                    >
                      ΓêÆ
                    </button>

                    <span>{cartQuantity}</span>

                    <button
                      type="button"
                      onClick={increaseQuantity}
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
                >
                  Buy Now
                </button>

              </div>
            </div>
          </section>

          {/* PRODUCT INFORMATION TABS */}

          <section className="product-tabs-card">
            <div
              className="product-tabs-navigation"
              role="tablist"
              aria-label="Product information"
            >
              {tabs.map((tab) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab}
                  className={
                    activeTab === tab ? "active" : ""
                  }
                  onClick={() => setActiveTab(tab)}
                >
                  {tab}
                </button>
              ))}
            </div>

            <div
              className="product-tabs-content"
              role="tabpanel"
            >
              {renderTabContent()}
            </div>
          </section>

          {/* CONTINUE SHOPPING */}

          <div className="back-to-shop">
            <Link to="/shop">
              ΓåÉ Continue Shopping
            </Link>
          </div>

        </div>
      </main>

      <Footer />
    </>
  );
}
