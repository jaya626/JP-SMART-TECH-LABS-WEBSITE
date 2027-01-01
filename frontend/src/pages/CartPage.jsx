import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ShoppingBag,
  Trash2,
  Minus,
  Plus,
  ArrowLeft,
  ShieldCheck,
  FileDown,
} from "lucide-react";

import Navbar from "../components/layout/Navbar";
import Footer from "../components/layout/Footer";

import { getApiErrorMessage, getAuthSession, isSignedIn } from "../services/api";
import {
  getCart,
  updateCartItem,
  removeCartItem,
  clearCart,
} from "../services/cartService";
import useShopCountsStore from "../store/shopCountsStore";
import { downloadCartCatalogue } from "../utils/cartCatalogue";
import CustomizationDetails from "../components/common/CustomizationDetails";

import "../styles/cart.css";
import { formatRupeeAmount } from "../utils/money";
import { lineLimit, stockOf } from "../utils/stock";

// Fast taps on +/- are batched into one request after this pause.
const QUANTITY_SAVE_DELAY_MS = 400;
const REQUESTS_PATH = "/customer-account?section=requests";

/* =========================================
   HELPERS
========================================= */

const formatPaise = (paise) =>
  `₹${formatRupeeAmount(Number(paise || 0) / 100)}`;

// The cart API returns live prices, images and material for each line.
function normalizeCartItem(item) {
  // An accepted quotation: several items at one agreed price.
  if (item.quotation) {
    const { title, request_number: number, lines, delivery_paise: deliveryPaise } = item.quotation;
    return {
      id: item.id,
      name: title,
      category: `Quotation ${number}`,
      image: lines.find((line) => line.image_url)?.image_url || null,
      imageAlt: title,
      quantity: 1,
      unitPaise: item.unit_price_paise,
      linePaise: item.line_total_paise,
      unavailable: !item.is_available,
      stock: null,
      quotedLines: lines,
      deliveryPaise,
    };
  }

  const product = item.products || {};
  const image = product.product_images?.[0] || null;

  return {
    id: item.id,
    productId: item.product_id,
    name: product.name || "Product unavailable",
    category: product.categories?.name || "Uncategorized",
    image: image?.image_url || null,
    imageAlt: image?.alt_text || product.name || "Product image",
    material: item.material?.name || null,
    quantity: Number(item.quantity || 1),
    unitPaise: item.unit_price_paise,
    linePaise: item.line_total_paise,
    priceChanged: Boolean(item.price_changed),
    unavailable: !item.is_available,
    needsDetails: Boolean(item.needs_customization),
    customization: item.customization,
    stock: stockOf(item.available_quantity),
  };
}

/* =========================================
   CART PAGE
========================================= */

export default function CartPage() {
  const [cartProducts, setCartProducts] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pendingIds, setPendingIds] = useState(() => new Set());
  const [clearing, setClearing] = useState(false);
  const [downloading, setDownloading] = useState(false);
  // Items whose new quantity is shown already but not yet saved.
  const [syncingIds, setSyncingIds] = useState(() => new Set());
  const quantityTimers = useRef(new Map());
  const wantedQuantity = useRef(new Map());

  /* ---------------------------------------
     FETCH CUSTOMER CART
     (silent = refresh in place without the loading screen)
  --------------------------------------- */

  const applyCart = useCallback((cart) => {
    setCartProducts((cart?.items || []).map(normalizeCartItem));
    setSummary(cart?.summary || null);
    useShopCountsStore.getState().setCartFromResponse(cart);
  }, []);

  const fetchCartData = useCallback(
    async ({ silent = false } = {}) => {
      try {
        if (!silent) setLoading(true);
        setError("");

        applyCart(await getCart());
      } catch (fetchError) {
        console.error("Cart API error:", fetchError);
        setError(
          getApiErrorMessage(
            fetchError,
            "Unable to load your cart. Please try again."
          )
        );
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [applyCart]
  );

  useEffect(() => {
    fetchCartData();
  }, [fetchCartData]);

  /* ---------------------------------------
     PER-ITEM ACTIONS
  --------------------------------------- */

  const setItemPending = (itemId, pending) => {
    setPendingIds((current) => {
      const next = new Set(current);
      if (pending) next.add(itemId);
      else next.delete(itemId);
      return next;
    });
  };

  const runItemAction = async (itemId, action, fallbackMessage) => {
    if (pendingIds.has(itemId) || clearing) return;

    setItemPending(itemId, true);
    setError("");

    try {
      await action();
      await fetchCartData({ silent: true });
    } catch (actionError) {
      console.error("Cart action error:", actionError);
      setError(getApiErrorMessage(actionError, fallbackMessage));

      // The item may have changed elsewhere: show the real cart.
      if (actionError?.status === 404) {
        await fetchCartData({ silent: true });
      }
    } finally {
      setItemPending(itemId, false);
    }
  };

  // Quantity changes show at once; the save runs in the background.
  const setItemSyncing = (itemId, syncing) => {
    setSyncingIds((current) => {
      if (current.has(itemId) === syncing) return current;
      const next = new Set(current);
      if (syncing) next.add(itemId);
      else next.delete(itemId);
      return next;
    });
  };

  const saveQuantity = async (itemId) => {
    quantityTimers.current.delete(itemId);

    try {
      // Keep saving until the server has the latest tapped value.
      let sent;
      while (wantedQuantity.current.get(itemId) !== sent) {
        sent = wantedQuantity.current.get(itemId);
        await updateCartItem(itemId, sent);
      }
      wantedQuantity.current.delete(itemId);
      if (quantityTimers.current.size === 0) {
        await fetchCartData({ silent: true });
      }
    } catch (actionError) {
      console.error("Cart action error:", actionError);
      wantedQuantity.current.delete(itemId);
      setError(getApiErrorMessage(actionError, "Unable to update cart quantity."));
      await fetchCartData({ silent: true });
    } finally {
      if (!quantityTimers.current.has(itemId)) setItemSyncing(itemId, false);
    }
  };

  const shopProducts = cartProducts.filter((item) => !item.quotedLines);

  // Every line of one product shares its stock.
  const productTotals = cartProducts.reduce((totals, item) => {
    totals[item.productId] = (totals[item.productId] || 0) + item.quantity;
    return totals;
  }, {});
  const limitFor = (item) =>
    lineLimit(item.stock, productTotals[item.productId] - item.quantity);
  const isOverStock = (item) =>
    !item.unavailable && item.stock !== null && productTotals[item.productId] > item.stock;

  const handleUpdateQuantity = (itemId, quantity) => {
    if (clearing || pendingIds.has(itemId)) return;

    const next = Math.max(1, quantity);
    setError("");

    setCartProducts((items) =>
      items.map((item) =>
        item.id === itemId
          ? {
              ...item,
              quantity: next,
              linePaise:
                item.unitPaise == null ? item.linePaise : item.unitPaise * next,
            }
          : item
      )
    );

    const alreadySaving = wantedQuantity.current.has(itemId) &&
      !quantityTimers.current.has(itemId);
    wantedQuantity.current.set(itemId, next);
    setItemSyncing(itemId, true);

    // A save already running picks up the new value when it finishes.
    if (alreadySaving) return;

    clearTimeout(quantityTimers.current.get(itemId));
    quantityTimers.current.set(
      itemId,
      setTimeout(() => saveQuantity(itemId), QUANTITY_SAVE_DELAY_MS)
    );
  };

  useEffect(() => {
    const timers = quantityTimers.current;
    return () => timers.forEach((timer) => clearTimeout(timer));
  }, []);

  const handleRemoveItem = (itemId) =>
    runItemAction(
      itemId,
      () => removeCartItem(itemId),
      "Unable to remove this product."
    );

  const handleClearCart = async () => {
    if (clearing || cartProducts.length === 0) return;

    if (!window.confirm("Remove all products from your cart?")) return;

    setClearing(true);
    setError("");

    try {
      await clearCart();
      await fetchCartData({ silent: true });
    } catch (clearError) {
      console.error("Clear cart error:", clearError);
      setError(getApiErrorMessage(clearError, "Unable to clear your cart."));
    } finally {
      setClearing(false);
    }
  };

  const handleDownloadCatalogue = async () => {
    if (downloading || shopProducts.length === 0) return;

    setDownloading(true);
    setError("");

    try {
      await downloadCartCatalogue(shopProducts, {
        subtotalPaise: shopProducts.reduce((total, item) => total + (item.unavailable ? 0 : Number(item.linePaise || 0)), 0),
      });
    } catch (downloadError) {
      console.error("Catalogue download error:", downloadError);
      setError("Unable to create the catalogue PDF. Please try again.");
    } finally {
      setDownloading(false);
    }
  };

  /* ---------------------------------------
     CART CALCULATIONS (from the server summary)
  --------------------------------------- */

  const isSyncing = syncingIds.size > 0;
  // While quantities are saving, total the visible lines locally.
  const localSubtotalPaise = cartProducts.reduce(
    (total, item) => total + (item.unavailable ? 0 : Number(item.linePaise || 0)),
    0
  );
  const subtotalPaise = isSyncing
    ? localSubtotalPaise
    : summary?.subtotal_paise ?? 0;
  const localItemCount = cartProducts.reduce(
    (total, item) => total + item.quantity,
    0
  );
  const totalItems = isSyncing
    ? localItemCount
    : summary?.item_count ?? localItemCount;
  const hasUnavailableProducts = cartProducts.some((item) => item.unavailable);
  const hasOverStock = cartProducts.some(isOverStock);
  const hasPriceChanges = cartProducts.some((item) => item.priceChanged);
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
            <section className="jp-empty-cart" aria-busy="true">
              <div className="jp-empty-icon">
                <ShoppingBag size={34} strokeWidth={1.8} />
              </div>

              <h1>Loading Your Cart</h1>

              <p>Fetching your cart and product information...</p>
            </section>
          ) : error && isCartEmpty ? (
            /* API ERROR */

            <section className="jp-empty-cart">
              <div className="jp-empty-icon">
                <ShoppingBag size={34} strokeWidth={1.8} />
              </div>

              <h1>Unable to Load Cart</h1>

              <p>{error}</p>

              <button
                type="button"
                className="jp-empty-cart-btn"
                onClick={() => fetchCartData()}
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

              <h1>Your Cart is Empty</h1>

              <p>
                Looks like you haven't added anything to
                your cart yet. Explore our collection and
                discover our products.
              </p>

              <Link to="/shop" className="jp-empty-cart-btn">
                Explore Products
              </Link>
            </section>
          ) : (
            /* POPULATED CART VIEW */

            <>
              {/* PAGE HEADER */}

              <header className="jp-cart-header">
                <div className="jp-cart-heading">
                  <span className="jp-cart-eyebrow">YOUR SELECTION</span>

                  <h1>Your Shopping Cart</h1>

                  <p>Review your selected products before checkout.</p>
                </div>

                <div className="jp-cart-header-actions">
                  {shopProducts.length > 0 && (
                    <button
                      type="button"
                      className="jp-catalogue-btn"
                      onClick={handleDownloadCatalogue}
                      disabled={downloading}
                    >
                      <FileDown size={16} />
                      {downloading ? "Preparing PDF..." : "Download catalogue (PDF)"}
                    </button>
                  )}

                  <Link to="/shop" className="jp-continue-top">
                    <ArrowLeft size={15} />
                    Continue Shopping
                  </Link>
                </div>
              </header>

              {error && (
                <p role="alert" className="jp-cart-error">
                  {error}
                </p>
              )}

              {hasPriceChanges && (
                <p role="status" className="jp-cart-info">
                  Some prices have changed since you added these products.
                  The cart shows the current prices.
                </p>
              )}

              {/* CART LAYOUT */}

              <div className="jp-cart-layout">

                {/* LEFT: CART ITEMS */}

                <section
                  className="jp-cart-items"
                  aria-busy={clearing || pendingIds.size > 0}
                >
                  {cartProducts.map((item) => {
                    const pending = pendingIds.has(item.id) || clearing;
                    const productPath = item.quotedLines
                      ? REQUESTS_PATH
                      : item.unavailable && !item.needsDetails
                      ? "/shop"
                      : `/product/${item.productId}`;

                    return (
                      <article
                        className={`jp-cart-product ${pending ? "is-pending" : ""}`}
                        key={item.id}
                      >

                        {/* PRODUCT IMAGE */}

                        <Link
                          to={productPath}
                          className="jp-cart-image"
                          aria-label={`View ${item.name}`}
                        >
                          {item.image ? (
                            <img src={item.image} alt={item.imageAlt} />
                          ) : (
                            <span aria-hidden="true">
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
                            {item.material && ` · ${item.material}`}
                          </span>

                          <Link to={productPath}>
                            <h3>{item.name}</h3>
                          </Link>

                          <strong className="jp-cart-unit-price">
                            {item.unavailable
                              ? item.needsDetails
                                ? "Needs your details"
                                : item.quotedLines
                                  ? "This quotation has expired or changed"
                                  : "Currently unavailable"
                              : formatPaise(item.unitPaise)}
                          </strong>

                          <CustomizationDetails customization={item.customization} />

                          {item.quotedLines && (
                            <ul className="jp-cart-quoted">
                              {item.quotedLines.map((line, index) => (
                                <li key={index}>
                                  {line.name}
                                  {line.material && ` · ${line.material}`}
                                  {" · "}{line.quantity} × {formatPaise(line.unit_price_paise)}
                                </li>
                              ))}
                              {item.deliveryPaise > 0 && <li>Delivery {formatPaise(item.deliveryPaise)}, added at checkout</li>}
                            </ul>
                          )}

                          {item.needsDetails && (
                            <p className="personalize-note">
                              This product is personalised. Remove it here, then{" "}
                              <Link to={productPath}>add it again with your details</Link>.
                            </p>
                          )}

                          {isOverStock(item) && (
                            <p className="jp-cart-stock-note" role="status">
                              {item.stock === 0
                                ? "Out of stock. Remove it to check out."
                                : `Only ${item.stock} left in stock. Lower the quantity to check out.`}
                            </p>
                          )}

                          {/* QUANTITY AND REMOVE */}

                          <div className="jp-cart-controls">
                            {!item.unavailable && !item.quotedLines && (
                              <div className="jp-quantity">
                                <button
                                  type="button"
                                  disabled={pending || item.quantity <= 1}
                                  onClick={() =>
                                    handleUpdateQuantity(item.id, item.quantity - 1)
                                  }
                                  aria-label={`Decrease quantity of ${item.name}`}
                                >
                                  <Minus size={13} />
                                </button>

                                <span aria-live="polite">
                                  <span className="sr-only">Quantity: </span>
                                  {item.quantity}
                                </span>

                                <button
                                  type="button"
                                  disabled={
                                    pending || item.quantity >= limitFor(item)
                                  }
                                  onClick={() =>
                                    handleUpdateQuantity(item.id, item.quantity + 1)
                                  }
                                  aria-label={`Increase quantity of ${item.name}`}
                                >
                                  <Plus size={13} />
                                </button>
                              </div>
                            )}

                            <button
                              type="button"
                              className="jp-remove-item"
                              disabled={pending || syncingIds.has(item.id)}
                              onClick={() => handleRemoveItem(item.id)}
                              aria-label={`Remove ${item.name} from cart`}
                            >
                              <Trash2 size={13} />
                              Remove
                            </button>
                          </div>
                        </div>

                        {/* PRODUCT TOTAL */}

                        <strong className="jp-cart-line-total">
                          {item.unavailable ? "—" : formatPaise(item.linePaise)}
                          {syncingIds.has(item.id) && (
                            <small className="jp-cart-saving" role="status">
                              Saving…
                            </small>
                          )}
                        </strong>
                      </article>
                    );
                  })}

                  {/* CONTINUE SHOPPING / CLEAR */}

                  <div className="jp-cart-bottom-actions">
                    <Link to="/shop" className="jp-continue-bottom">
                      <ArrowLeft size={16} />
                      Continue Shopping
                    </Link>

                    <button
                      type="button"
                      className="jp-remove-item"
                      onClick={handleClearCart}
                      disabled={clearing || pendingIds.size > 0 || isSyncing}
                    >
                      <Trash2 size={13} />
                      {clearing ? "Clearing..." : "Clear Cart"}
                    </button>
                  </div>
                </section>

                {/* RIGHT: ORDER SUMMARY */}

                <aside className="jp-order-summary">
                  <div className="jp-summary-header">
                    <h2>Order Summary</h2>

                    <span>
                      {totalItems} {totalItems === 1 ? "Item" : "Items"}
                    </span>
                  </div>

                  {/* SUBTOTAL */}

                  <div className="jp-summary-row">
                    <span>Subtotal</span>
                    <strong>{formatPaise(subtotalPaise)}</strong>
                  </div>

                  {/* SHIPPING */}

                  <div className="jp-summary-row">
                    <span>Shipping</span>
                    <strong className="jp-shipping-text">
                      Calculated at checkout
                    </strong>
                  </div>

                  <div className="jp-summary-divider" />

                  {/* TOTAL */}

                  <div className="jp-summary-total">
                    <span>Total</span>
                    <strong>{formatPaise(subtotalPaise)}</strong>
                  </div>

                  {/* CHECKOUT */}

                  {hasUnavailableProducts ? (
                    <button type="button" className="jp-cart-checkout" disabled>
                      Remove Unavailable Products
                    </button>
                  ) : hasOverStock ? (
                    <button type="button" className="jp-cart-checkout" disabled>
                      Lower Quantity to Check Out
                    </button>
                  ) : (
                    <Link
                      to={isSignedIn(getAuthSession()) ? "/checkout" : "/login"}
                      state={
                        isSignedIn(getAuthSession())
                          ? undefined
                          : { from: { pathname: "/cart" } }
                      }
                      className="jp-cart-checkout"
                      aria-disabled={pendingIds.size > 0 || clearing || isSyncing}
                      onClick={(event) => {
                        // Wait for quantity changes to finish first.
                        if (pendingIds.size > 0 || clearing || isSyncing) {
                          event.preventDefault();
                        }
                      }}
                    >
                      {isSyncing
                        ? "Saving cart…"
                        : isSignedIn(getAuthSession())
                          ? "Proceed to Checkout"
                          : "Sign in to Checkout"}
                    </Link>
                  )}

                  {/* ASSURANCE */}

                  <div className="jp-cart-assurance">
                    <ShieldCheck size={14} />
                    <span>Secure checkout · Quality assured</span>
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
