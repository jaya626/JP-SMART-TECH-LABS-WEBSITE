
import { Link } from "react-router-dom";
import {
  ShoppingCart,
  ShoppingBag,
  Trash2,
  Minus,
  Plus,
  ArrowLeft,
  ShieldCheck,
} from "lucide-react";

import Navbar from "../components/layout/Navbar";
import Footer from "../components/layout/Footer";

import { products } from "../utils/products";
import useCartStore from "../store/cartStore";

import "../styles/cart.css";

const formatPrice = (price) =>
  `₹${price.toLocaleString("en-IN")}`;

export default function CartPage() {

  /* =========================================
     CART STORE
  ========================================= */

  const items = useCartStore((state) => state.items);

  const updateQuantity = useCartStore(
    (state) => state.updateQuantity
  );

  const removeFromCart = useCartStore(
    (state) => state.removeFromCart
  );

  /* =========================================
     CART PRODUCTS
  ========================================= */

  const cartProducts = items
    .map((item) => {
      const product = products.find(
        (product) => product.id === item.id
      );

      return product
        ? {
            ...product,
            quantity: item.quantity,
          }
        : null;
    })
    .filter(Boolean);

  /* =========================================
     CART CALCULATIONS
  ========================================= */

  const subtotal = cartProducts.reduce(
    (total, item) =>
      total + item.price * item.quantity,
    0
  );

  const totalItems = cartProducts.reduce(
    (total, item) =>
      total + item.quantity,
    0
  );

  /* =========================================
     EMPTY CART
  ========================================= */

  const isCartEmpty = cartProducts.length === 0;

  return (
    <>
      <Navbar />

      <main className="jp-cart-page">

        <div className="jp-cart-container">

          {/* =================================
              EMPTY CART VIEW
          ================================= */}

          {isCartEmpty ? (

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

            /* =================================
               POPULATED CART VIEW
            ================================= */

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

              {/* CART LAYOUT */}

              <div className="jp-cart-layout">

                {/* =================================
                    LEFT: CART ITEMS
                ================================= */}

                <section className="jp-cart-items">

                  {cartProducts.map((item) => (

                    <article
                      className="jp-cart-product"
                      key={item.id}
                    >

                      {/* PRODUCT IMAGE */}

                      <Link
                        to={`/product/${item.id}`}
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
                            {String(item.id).padStart(2, "0")}
                          </span>

                        )}

                      </Link>

                      {/* PRODUCT DETAILS */}

                      <div className="jp-cart-product-info">

                        <span className="jp-cart-category">
                          {item.category}
                        </span>

                        <Link to={`/product/${item.id}`}>
                          <h3>{item.name}</h3>
                        </Link>

                        <strong className="jp-cart-unit-price">
                          {formatPrice(item.price)}
                        </strong>

                        {/* QUANTITY AND REMOVE */}

                        <div className="jp-cart-controls">

                          <div className="jp-quantity">

                            <button
                              type="button"
                              disabled={item.quantity <= 1}
                              onClick={() =>
                                updateQuantity(
                                  item.id,
                                  item.quantity - 1,
                                  item.stock
                                )
                              }
                              aria-label="Decrease quantity"
                            >
                              <Minus size={13} />
                            </button>

                            <span>
                              {item.quantity}
                            </span>

                            <button
                              type="button"
                              disabled={
                                item.quantity >= item.stock
                              }
                              onClick={() =>
                                updateQuantity(
                                  item.id,
                                  item.quantity + 1,
                                  item.stock
                                )
                              }
                              aria-label="Increase quantity"
                            >
                              <Plus size={13} />
                            </button>

                          </div>

                          <button
                            type="button"
                            className="jp-remove-item"
                            onClick={() =>
                              removeFromCart(item.id)
                            }
                          >
                            <Trash2 size={13} />
                            Remove
                          </button>

                        </div>

                      </div>

                      {/* PRODUCT TOTAL */}

                      <strong className="jp-cart-line-total">
                        {formatPrice(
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

                {/* =================================
                    RIGHT: ORDER SUMMARY
                ================================= */}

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

                  <Link
                    to="/checkout"
                    className="jp-cart-checkout"
                  >
                    Proceed to Checkout
                  </Link>

                  {/* ASSURANCE */}

                  <div className="jp-cart-assurance">

                    <ShieldCheck size={14} />

                    <span>
                      Secure checkout Â· Quality assured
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

