import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ShoppingBag,
  Trash2,
  Minus,
  Plus,
  ArrowLeft,
  ShieldCheck,
} from "lucide-react";

import Navbar from "../components/layout/Navbar";
import Footer from "../components/layout/Footer";

import { getProductById } from "../services/productService";
import {
  getCart,
  updateCartItem,
  removeCartItem,
} from "../services/cartService";

import "../styles/cart.css";

/* =========================================
   HELPERS
========================================= */

const formatPrice = (price) =>
  `â‚¹${Number(price || 0).toLocaleString("en-IN")}`;

function extractProduct(response) {
  return (
    response?.data?.data ||
    response?.data ||
    response
  );
}

function normalizeProduct(product) {
  const images = product?.product_images || [];

  const primaryImage =
    images.find((image) => image.is_primary) ||
    images[0];

  const image =
    primaryImage?.public_url ||
    primaryImage?.image_url ||
    primaryImage?.url ||
    product?.image_url ||
    null;

  return {
    name: product?.name || "Untitled Product",
    category: product?.categories?.name || "Uncategorized",
    image,
  };
}

/* =========================================
   CART PAGE
========================================= */

export default function CartPage() {
  const [cartProducts, setCartProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionLoading, setActionLoading] = useState(false);

  /* ---------------------------------------
     FETCH CUSTOMER CART
  --------------------------------------- */

  const fetchCartData = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const cart = await getCart();
      const items = Array.isArray(cart?.items) ? cart.items : [];

      const results = await Promise.all(
        items.map(async (cartItem) => {
          const productId = cartItem.product_id;
          const nestedProduct = cartItem.products || {};

          let productDetails = {
            name: nestedProduct.name || "Product Unavailable",
            category: "Uncategorized",
            image: null,
          };

          let unavailable =
            !nestedProduct.id ||
            nestedProduct.status !== "active";

          if (productId && !unavailable) {
            try {
              const response = await getProductById(productId);
              const product = extractProduct(response);

              if (product?.id) {
                productDetails = normalizeProduct(product);
                unavailable = product.status !== "active";
              }
            } catch (productError) {
              // Use the product information returned by the cart API.
              console.warn(
                `Using saved cart product data for ${productId}:`,
                productError
              );
            }
          }

          const savedPrice = Number(
            cartItem.price_at_addition_paise ?? 0
          );

          return {
            id: cartItem.id,
            productId,
            name: productDetails.name,
            category: productDetails.category,
            image: productDetails.image,
            quantity: Number(cartItem.quantity || 1),
            price: savedPrice / 100,
            unavailable,
          };
        })
      );

      setCartProducts(results);
    } catch (fetchError) {
      console.error("Cart API error:", fetchError);

      setError(
        fetchError?.message ||
        "Unable to load your cart. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCartData();
  }, [fetchCartData]);

  /* ---------------------------------------
     UPDATE QUANTITY
  --------------------------------------- */

  const handleUpdateQuantity = async (itemId, quantity) => {
    try {
      setActionLoading(true);
      setError("");

      await updateCartItem(itemId, quantity);
      await fetchCartData();
    } catch (updateError) {
      console.error("Cart quantity update error:", updateError);
      setError(
        updateError?.message ||
        "Unable to update cart quantity."
      );
    } finally {
      setActionLoading(false);
    }
  };

  /* ---------------------------------------
     REMOVE CART ITEM
  --------------------------------------- */

  const handleRemoveItem = async (itemId) => {
    try {
      setActionLoading(true);
      setError("");

      await removeCartItem(itemId);
      await fetchCartData();
    } catch (removeError) {
      console.error("Cart remove error:", removeError);
      setError(
        removeError?.message ||
        "Unable to remove this product."
      );
    } finally {
      setActionLoading(false);
    }
  };

  /* ---------------------------------------
     CART CALCULATIONS
  --------------------------------------- */

  const availableProducts = useMemo(
    () => cartProducts.filter((item) => !item.unavailable),
    [cartProducts]
  );

  const subtotal = availableProducts.reduce(
    (total, item) => total + item.price * item.quantity,
    0
  );

  const totalItems = cartProducts.reduce(
    (total, item) => total + item.quantity,
    0
  );

  const hasUnavailableProducts = cartProducts.some(
    (item) => item.unavailable
  );

  const isCartEmpty = cartProducts.length === 0;

  /* =======================================
     RENDER
  ======================================= */

  return (
    <>
      <Navbar />

      <main className="jp-cart-page">
        <div className="jp-cart-container">

          {/* LOADING */}

          {loading ? (
            <section className="jp-empty-cart">
              <div className="jp-empty-icon">
                <ShoppingBag size={34} strokeWidth={1.8} />
              </div>

              <h2>Loading Your Cart</h2>

              <p>
                Fetching your cart and product information...
              </p>
            </section>
          ) : error && cartProducts.length === 0 ? (
            /* API ERROR */

            <section className="jp-empty-cart">
              <div className="jp-empty-icon">
                <ShoppingBag size={34} strokeWidth={1.8} />
              </div>

              <h2>Unable to Load Cart</h2>

              <p>{error}</p>

              <button
                type="button"
                className="jp-empty-cart-btn"
                onClick={fetchCartData}
              >
                Try Again
              </button>
            </section>
          ) : isCartEmpty ? (
            /* EMPTY CART VIEW */

            <section className="jp-empty-cart">
              <div className="jp-empty-icon">
                <ShoppingBag size={34} strokeWidth={1.8} />
              </div>

              <h2>Your Cart is Empty</h2>

              <p>
                Looks like you haven't added anything to
                your cart yet. Explore our collection and
                discover our products.
              </p>

              <Link
                to="/shop"
                className="jp-empty-cart-btn"
              >
                Explore Products
              </Link>
            </section>
          ) : (
            /* POPULATED CART VIEW */

            <>
              {/* PAGE HEADER */}

              <header className="jp-cart-header">
                <div className="jp-cart-heading">
                  <span className="jp-cart-eyebrow">
                    YOUR SELECTION
                  </span>

                  <h1>Your Shopping Cart</h1>

                  <p>
                    Review your selected products before checkout.
                  </p>
                </div>

                <Link
                  to="/shop"
                  className="jp-continue-top"
                >
                  <ArrowLeft size={15} />
                  Continue Shopping
                </Link>
              </header>

              {error && (
                <p role="alert" className="jp-cart-error">
                  {error}
                </p>
              )}

              {/* CART LAYOUT */}

              <div className="jp-cart-layout">

                {/* LEFT: CART ITEMS */}

                <section className="jp-cart-items">
                  {cartProducts.map((item) => (
                    <article
                      className="jp-cart-product"
                      key={item.id}
                    >

                      {/* PRODUCT IMAGE */}

                      <Link
                        to={
                          item.unavailable
                            ? "/shop"
                            : `/product/${item.productId}`
                        }
                        className="jp-cart-image"
                        aria-label={`View ${item.name}`}
                      >
                        {item.image ? (
                          <img
                            src={item.image}
                            alt={item.name}
                          />
                        ) : (
                          <span>
                            {item.unavailable
                              ? "!"
                              : item.name.slice(0, 2).toUpperCase()}
                          </span>
                        )}
                      </Link>

                      {/* PRODUCT DETAILS */}

                      <div className="jp-cart-product-info">
                        <span className="jp-cart-category">
                          {item.category}
                        </span>

                        <Link
                          to={
                            item.unavailable
                              ? "/shop"
                              : `/product/${item.productId}`
                          }
                        >
                          <h3>{item.name}</h3>
                        </Link>

                        <strong className="jp-cart-unit-price">
                          {item.unavailable
                            ? "Currently unavailable"
                            : formatPrice(item.price)}
                        </strong>

                        {/* QUANTITY AND REMOVE */}

                        <div className="jp-cart-controls">
                          {!item.unavailable && (
                            <div className="jp-quantity">
                              <button
                                type="button"
                                disabled={
                                  actionLoading ||
                                  item.quantity <= 1
                                }
                                onClick={() =>
                                  handleUpdateQuantity(
                                    item.id,
                                    item.quantity - 1
                                  )
                                }
                                aria-label="Decrease quantity"
                              >
                                <Minus size={13} />
                              </button>

                              <span>{item.quantity}</span>

                              <button
                                type="button"
                                disabled={
                                  actionLoading ||
                                  item.quantity >= 99
                                }
                                onClick={() =>
                                  handleUpdateQuantity(
                                    item.id,
                                    item.quantity + 1
                                  )
                                }
                                aria-label="Increase quantity"
                              >
                                <Plus size={13} />
                              </button>
                            </div>
                          )}

                          <button
                            type="button"
                            className="jp-remove-item"
                            disabled={actionLoading}
                            onClick={() =>
                              handleRemoveItem(item.id)
                            }
                          >
                            <Trash2 size={13} />
                            Remove
                          </button>
                        </div>
                      </div>

                      {/* PRODUCT TOTAL */}

                      <strong className="jp-cart-line-total">
                        {item.unavailable
                          ? "â€”"
                          : formatPrice(
                              item.price * item.quantity
                            )}
                      </strong>
                    </article>
                  ))}

                  {/* CONTINUE SHOPPING */}

                  <Link
                    to="/shop"
                    className="jp-continue-bottom"
                  >
                    <ArrowLeft size={16} />
                    Continue Shopping
                  </Link>
                </section>

                {/* RIGHT: ORDER SUMMARY */}

                <aside className="jp-order-summary">
                  <div className="jp-summary-header">
                    <h2>Order Summary</h2>

                    <span>
                      {totalItems}{" "}
                      {totalItems === 1 ? "Item" : "Items"}
                    </span>
                  </div>

                  {/* SUBTOTAL */}

                  <div className="jp-summary-row">
                    <span>Subtotal</span>

                    <strong>
                      {formatPrice(subtotal)}
                    </strong>
                  </div>

                  {/* SHIPPING */}

                  <div className="jp-summary-row">
                    <span>Shipping</span>

                    <strong className="jp-shipping-text">
                      Calculated at checkout
                    </strong>
                  </div>

                  <div className="jp-summary-divider" />

                  {/* COUPON */}

                  <div className="jp-coupon">
                    <label htmlFor="jp-coupon">
                      Coupon Code
                    </label>

                    <div className="jp-coupon-input">
                      <input
                        id="jp-coupon"
                        type="text"
                        placeholder="Enter coupon code"
                        disabled
                      />

                      <button
                        type="button"
                        disabled
                      >
                        Apply
                      </button>
                    </div>

                    <small>
                      Coupon support will be enabled during checkout.
                    </small>
                  </div>

                  <div className="jp-summary-divider" />

                  {/* TOTAL */}

                  <div className="jp-summary-total">
                    <span>Total</span>

                    <strong>
                      {formatPrice(subtotal)}
                    </strong>
                  </div>

                  {/* CHECKOUT */}

                  {hasUnavailableProducts ? (
                    <button
                      type="button"
                      className="jp-cart-checkout"
                      disabled
                    >
                      Remove Unavailable Products
                    </button>
                  ) : (
                    <Link
                      to="/checkout"
                      className="jp-cart-checkout"
                    >
                      Proceed to Checkout
                    </Link>
                  )}

                  {/* ASSURANCE */}

                  <div className="jp-cart-assurance">
                    <ShieldCheck size={14} />

                    <span>
                      Secure checkout Ã‚Â· Quality assured
                    </span>
                  </div>
                </aside>
              </div>
            </>
          )}
        </div>
      </main>

      <Footer />
    </>
  );
}


