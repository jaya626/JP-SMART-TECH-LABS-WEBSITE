import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Heart,
  ShoppingCart,
  ArrowRight,
  Loader2,
  RefreshCw,
  Package,
} from "lucide-react";

import { getWishlist, removeWishlistItem } from "../../services/wishlistService";
import { addCartItem, getCart } from "../../services/cartService";
import { getApiErrorMessage } from "../../services/api";
import useShopCountsStore from "../../store/shopCountsStore";
import { formatPaise } from "../../utils/orderFormat";

// One wishlist entry from the API. The product may be missing or archived;
// such entries stay listed so they can be removed.
const normalize = (item) => {
  const product = item.products;
  const images = product?.product_images || [];
  const image = images.find((entry) => entry.is_primary) || images[0] || null;
  const sale = product?.sale_price_paise;

  return {
    id: item.product_id,
    name: product?.name || "Product unavailable",
    category: product?.categories?.name || "Uncategorized",
    pricePaise: sale != null ? sale : product?.base_price_paise ?? null,
    originalPaise: sale != null ? product?.base_price_paise : null,
    image: image?.image_url || null,
    imageAlt: image?.alt_text || product?.name || "",
    available: product?.status === "active",
    needsDetails: Boolean(product?.requires_customization),
  };
};

const WishlistSection = ({ onCountChange }) => {
  const navigate = useNavigate();
  const [wishlist, setWishlist] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [pendingId, setPendingId] = useState(null);
  const [notice, setNotice] = useState(null);

  const loadWishlist = useCallback(async () => {
    setIsLoading(true);
    setError("");

    try {
      const data = await getWishlist();
      const items = (data?.items || []).map(normalize);

      // Available products first.
      items.sort((a, b) => Number(b.available) - Number(a.available));

      setWishlist(items);
      useShopCountsStore.getState().setWishlistCount(items.length);
    } catch (loadError) {
      setError(getApiErrorMessage(loadError, "Unable to load your wishlist."));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWishlist();
  }, [loadWishlist]);

  useEffect(() => {
    onCountChange?.(wishlist.length);
  }, [wishlist.length, onCountChange]);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(() => setNotice(null), 3500);
    return () => clearTimeout(timer);
  }, [notice]);

  const removeProduct = async (product) => {
    if (pendingId) return;
    setPendingId(product.id);

    try {
      await removeWishlistItem(product.id);

      setWishlist((previous) => {
        const next = previous.filter((item) => item.id !== product.id);
        useShopCountsStore.getState().setWishlistCount(next.length);
        return next;
      });

      setNotice({ type: "success", text: `${product.name} removed from your wishlist.` });
    } catch (removeError) {
      setNotice({ type: "error", text: getApiErrorMessage(removeError, "Unable to remove this product.") });
    } finally {
      setPendingId(null);
    }
  };

  const addToCart = async (product) => {
    if (!product.available || pendingId) return;

    // Personalised: the customer adds their photo or text on its page.
    if (product.needsDetails) {
      navigate(`/product/${product.id}`);
      return;
    }

    setPendingId(product.id);

    try {
      await addCartItem({ productId: product.id, quantity: 1 });

      const cart = await getCart().catch(() => null);
      if (cart) useShopCountsStore.getState().setCartFromResponse(cart);

      setNotice({
        type: "success",
        text: `${product.name} added to your cart.`,
        showCart: true,
      });
    } catch (cartError) {
      setNotice({ type: "error", text: getApiErrorMessage(cartError, "Unable to add this product to your cart.") });
    } finally {
      setPendingId(null);
    }
  };

  return (
    <div className="wishlist-section">

      <div className="wishlist-page-heading">
        <div>
          <h2>My Wishlist</h2>
          <p>Your favourite products, saved in one place.</p>
        </div>

        <div className="wishlist-count">
          <Heart size={17} />
          {wishlist.length} Saved {wishlist.length === 1 ? "Item" : "Items"}
        </div>
      </div>

      {notice && (
        <p className={`account-notice ${notice.type}`} role="status">
          {notice.text}{" "}
          {notice.showCart && <Link to="/cart">View cart</Link>}
        </p>
      )}

      {isLoading ? (
        <div className="account-state">
          <Loader2 size={26} className="account-spin" />
          <p>Loading your wishlist...</p>
        </div>
      ) : error ? (
        <div className="account-state error">
          <p>{error}</p>
          <button type="button" onClick={loadWishlist}>
            <RefreshCw size={15} /> Try Again
          </button>
        </div>
      ) : wishlist.length > 0 ? (
        <>
          <div className="wishlist-grid">
            {wishlist.map((product) => {
              const isPending = pendingId === product.id;

              return (
                <div
                  className={`wishlist-product-card ${isPending ? "is-pending" : ""}`}
                  key={product.id}
                >
                  <div className="wishlist-product-image">
                    {product.image ? (
                      <img
                        src={product.image}
                        alt={product.imageAlt}
                        loading="lazy"
                        onError={(event) => {
                          event.currentTarget.style.display = "none";
                        }}
                      />
                    ) : (
                      <Package size={40} className="wishlist-image-placeholder" />
                    )}

                    <button
                      type="button"
                      className="wishlist-remove-button"
                      onClick={() => removeProduct(product)}
                      aria-label={`Remove ${product.name} from wishlist`}
                      title="Remove from wishlist"
                      disabled={Boolean(pendingId)}
                    >
                      <Heart size={18} fill="currentColor" />
                    </button>

                    <span
                      className={
                        product.available
                          ? "wishlist-stock available"
                          : "wishlist-stock unavailable"
                      }
                    >
                      {product.available ? "Available" : "No longer available"}
                    </span>
                  </div>

                  <div className="wishlist-product-info">
                    <span className="wishlist-category">{product.category}</span>

                    <h3>
                      {product.available ? (
                        <Link to={`/product/${product.id}`}>{product.name}</Link>
                      ) : (
                        product.name
                      )}
                    </h3>

                    {product.pricePaise != null && (
                      <div className="wishlist-price">
                        <strong>{formatPaise(product.pricePaise)}</strong>
                        {product.originalPaise != null && (
                          <del>{formatPaise(product.originalPaise)}</del>
                        )}
                      </div>
                    )}

                    <button
                      type="button"
                      className="wishlist-cart-button"
                      disabled={!product.available || Boolean(pendingId)}
                      onClick={() => addToCart(product)}
                    >
                      <ShoppingCart size={17} />
                      {!product.available
                        ? "Currently Unavailable"
                        : isPending
                          ? "Please wait..."
                          : product.needsDetails
                            ? "Personalise"
                            : "Add to Cart"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="account-section-links">
            <Link to="/wishlist" className="account-link-button secondary">
              Open Full Wishlist <ArrowRight size={16} />
            </Link>
            <Link to="/cart" className="account-link-button">
              Go to Cart <ArrowRight size={16} />
            </Link>
          </div>
        </>
      ) : (
        <div className="wishlist-empty">
          <div className="wishlist-empty-icon">
            <Heart size={38} />
          </div>

          <h3>Your Wishlist is Empty</h3>

          <p>
            You haven't saved any products yet.
            Explore our store and save your favourites!
          </p>

          <Link to="/shop" className="wishlist-shop-button">
            Explore Products <ArrowRight size={16} />
          </Link>
        </div>
      )}

    </div>
  );
};

export default WishlistSection;
