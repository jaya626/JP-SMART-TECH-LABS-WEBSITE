
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import Navbar from "../components/layout/Navbar";
import Footer from "../components/layout/Footer";
import { products } from "../utils/products";
import "../styles/product-details.css";

const tabs = [
  "Description",
  "Specification",
  "Warranty",
  "Reviews",
];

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

export default function ProductDetailsPage() {
  const { productId, id } = useParams();
  const currentProductId = productId ?? id;

  const product = products.find(
    (item) => String(item.id) === String(currentProductId)
  );

  const [cartQuantity, setCartQuantity] = useState(0);
  const [activeTab, setActiveTab] = useState("Description");
  const [isWishlisted, setIsWishlisted] = useState(false);

  if (!product) {
    return (
      <>
        <Navbar />
        <main className="product-not-found">
          <h2>Product Not Found</h2>
          <p>The product you're looking for does not exist.</p>
          <Link to="/shop">Back to Shop</Link>
        </main>
        <Footer />
      </>
    );
  }

  // Wishlist
  const toggleWishlist = () => {
    setIsWishlisted((previous) => !previous);
  };

  // Share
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

  // Add first item
  const handleAddToCart = () => {
    if (product.stock > 0) {
      setCartQuantity(1);
    }
  };

  // Increase quantity
  const increaseQuantity = () => {
    setCartQuantity((previous) =>
      Math.min(product.stock, previous + 1)
    );
  };

  // Decrease quantity
  const decreaseQuantity = () => {
    setCartQuantity((previous) =>
      Math.max(0, previous - 1)
    );
  };

  // Buy Now
  const handleBuyNow = () => {
    const quantityToBuy = cartQuantity > 0 ? cartQuantity : 1;

    alert(
      `Buy Now selected for ${quantityToBuy} Ã— ${product.name}. Checkout integration will be connected next.`
    );
  };

  // Tab content
  const renderTabContent = () => {
    switch (activeTab) {
      case "Description":
        return (
          <div>
            <h3>About this Product</h3>
            <p>{product.description}</p>
          </div>
        );

      case "Specification":
        return (
          <div>
            <h3>Technical Specifications</h3>

            {Object.keys(product.specifications || {}).length > 0 ? (
              <div className="specification-table">
                {Object.entries(product.specifications || {}).map(
                  ([label, value]) => (
                    <div className="specification-row" key={label}>
                      <span>{label}</span>
                      <strong>{value}</strong>
                    </div>
                  )
                )}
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

            <div className="warranty-highlight">
              <span className="warranty-icon">âœ“</span>
              <div>
                <strong>
                  {product.warranty?.duration || "Not specified"}
                </strong>
                <p>Warranty period</p>
              </div>
            </div>

            <div className="warranty-details">
              <p>
                <strong>Coverage:</strong>{" "}
                {product.warranty?.coverage || "Not specified"}
              </p>
              <p>
                {product.warranty?.terms ||
                  "Contact us for warranty details."}
              </p>
            </div>
          </div>
        );

      case "Reviews":
        return (
          <div>
            <h3>Customer Reviews</h3>

            {product.reviews?.length > 0 ? (
              product.reviews.map((review, index) => (
                <article className="review-item" key={index}>
                  <div className="review-heading">
                    <strong>{review.name}</strong>
                    <span>{"â˜…".repeat(review.rating)}</span>
                  </div>
                  <p>{review.comment}</p>
                </article>
              ))
            ) : (
              <div className="no-reviews">
                <span>â˜†</span>
                <h4>No Reviews Yet</h4>
                <p>
                  Be the first to share your experience with this product.
                </p>
              </div>
            )}
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <>
      <Navbar />

      <main className="product-details-page">
        <div className="product-details-container">

          {/* Breadcrumb */}
          <div className="product-details-topbar">
            <nav className="product-breadcrumb">
              <Link to="/">Home</Link>
              <span>/</span>
              <Link to="/shop">Shop</Link>
              <span>/</span>
              <span>{product.name}</span>
            </nav>
          </div>

          {/* Product Layout */}
          <section className="product-details-layout">

            {/* Product Image */}
            <div className="product-details-image">
              <span className="product-image-number">
                {String(product.id).padStart(2, "0")}
              </span>

              {/* Wishlist and Share */}
              <div className="product-image-actions">
                <button
                  type="button"
                  className={`details-icon-btn wishlist-detail-btn ${
                    isWishlisted ? "active" : ""
                  }`}
                  onClick={toggleWishlist}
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

            {/* Product Information */}
            <div className="product-information">

              <span className="details-category">
                {product.category}
              </span>

              <h1>{product.name}</h1>

              <p className="details-price">
                ₹{product.price.toLocaleString("en-IN")}
              </p>

              <p className="details-description">
                {product.description}
              </p>

              {/* Stock */}
              <div className="details-stock">
                <span className="stock-dot" />
                {product.stock > 0
                  ? `In Stock (${product.stock} available)`
                  : "Out of Stock"}
              </div>

              {/* SINGLE PURCHASE ROW */}
              <div className="product-purchase-actions">

                {/* Add to Cart OR Quantity Stepper */}
                {cartQuantity === 0 ? (
                  <button
                    type="button"
                    className="details-add-cart"
                    disabled={product.stock <= 0}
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
                      âˆ’
                    </button>

                    <span>{cartQuantity}</span>

                    <button
                      type="button"
                      disabled={cartQuantity >= product.stock}
                      onClick={increaseQuantity}
                      aria-label="Increase quantity"
                    >
                      +
                    </button>
                  </div>
                )}

                {/* Buy Now */}
                <button
                  type="button"
                  className="details-buy-now"
                  disabled={product.stock <= 0}
                  onClick={handleBuyNow}
                >
                  Buy Now
                </button>
              </div>
            </div>
          </section>

          {/* Product Tabs */}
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
                  className={activeTab === tab ? "active" : ""}
                  onClick={() => setActiveTab(tab)}
                >
                  {tab}
                </button>
              ))}
            </div>

            <div className="product-tabs-content" role="tabpanel">
              {renderTabContent()}
            </div>
          </section>

          {/* Continue Shopping */}
          <div className="back-to-shop">
            <Link to="/shop">â† Continue Shopping</Link>
          </div>

        </div>
      </main>

      <Footer />
    </>
  );
}

