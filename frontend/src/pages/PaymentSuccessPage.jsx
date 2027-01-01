import { Link, Navigate, useLocation } from "react-router-dom";
import { PackageCheck } from "lucide-react";

import Navbar from "../components/layout/Navbar";
import Footer from "../components/layout/Footer";
import { whatsappLink } from "../data/contact";
import { getAuthSession } from "../services/api";
import { formatRupeeAmount } from "../utils/money";
import "../styles/thank-you.css";

const formatPaise = (paise) => `₹${formatRupeeAmount(Number(paise || 0) / 100)}`;

const ORDERS_PATH = "/customer-account?section=orders";

/**
 * The "Thank you" page after an order. Checkout passes the order and its
 * summary in the navigation state, so a refresh keeps the page. Opened
 * directly, it goes to the customer's orders.
 */
export default function PaymentSuccessPage() {
  const { state } = useLocation();
  const order = state?.order;

  if (!order?.order_number) return <Navigate to={ORDERS_PATH} replace />;

  const { items = [], address, delivery, subtotal_paise, discount_paise, coupon, shipping_paise, placedAt } =
    state.summary || {};
  const isCod = order.payment_method === "cod";
  const firstName = getAuthSession()?.profile?.full_name?.trim().split(/\s+/)[0];
  const total = formatPaise(order.total_paise);

  const steps = [
    ["We check your order", "You can follow every step in My Orders."],
    ["We make and pack it", "We'll email you when it ships."],
    ["It reaches you", [delivery && `${delivery}.`, isCod && `Please keep ${total} ready.`].filter(Boolean).join(" ")],
  ];

  return (
    <>
      <Navbar />

      <main className="thanks-page">
        <div className="thanks-layout">
          <section className="thanks-main">
            {/* A tick that builds up layer by layer, like a print. */}
            <svg className="thanks-tick" viewBox="0 0 96 96" aria-hidden="true">
              <defs>
                <pattern id="thanks-layers" width="96" height="6" patternUnits="userSpaceOnUse">
                  <rect width="96" height="5" />
                </pattern>
              </defs>
              <path d="M10 50 L26 34 L41 49 L72 16 L88 32 L41 82 Z" />
            </svg>

            <h1>Thank you{firstName ? `, ${firstName}` : ""}!</h1>
            <p className="thanks-lead">
              {isCod
                ? `Your order is placed. You pay ${total} when it is delivered.`
                : `Your payment of ${total} is received and your order is placed.`}
            </p>
            <p className="thanks-number">
              Order number <strong>{order.order_number}</strong>
            </p>

            <h2>What happens next</h2>
            <ol className="thanks-steps">
              {steps.map(([title, text]) => (
                <li key={title}>
                  <strong>{title}</strong>
                  {text && <p>{text}</p>}
                </li>
              ))}
            </ol>

            <div className="thanks-actions">
              <Link to={ORDERS_PATH} className="thanks-btn primary">View my orders</Link>
              <Link to="/shop" className="thanks-btn">Continue shopping</Link>
            </div>

            <p className="thanks-help">
              Need to change something?{" "}
              <a
                href={whatsappLink(`Hi, I have a question about my order ${order.order_number}.`)}
                target="_blank"
                rel="noreferrer"
              >
                Message us on WhatsApp
              </a>
            </p>
          </section>

          <aside className="thanks-summary" aria-label="Order summary">
            <h2>Your order</h2>

            {items.length > 0 && (
              <ul className="thanks-items">
                {items.map((item, index) => (
                  <li key={index}>
                    <span className="thanks-item-image">
                      {item.image ? <img src={item.image} alt="" /> : <PackageCheck size={22} />}
                    </span>
                    <span className="thanks-item-name">
                      {item.name}
                      <small>
                        Qty {item.quantity}
                        {item.material ? `, ${item.material}` : ""}
                      </small>
                    </span>
                    <strong>{formatPaise(item.total_paise)}</strong>
                  </li>
                ))}
              </ul>
            )}

            <dl className="thanks-prices">
              {state.summary && (
                <>
                  <div>
                    <dt>Subtotal</dt>
                    <dd>{formatPaise(subtotal_paise)}</dd>
                  </div>
                  {discount_paise > 0 && (
                    <div className="saved">
                      <dt>Discount{coupon ? ` (${coupon})` : ""}</dt>
                      <dd>-{formatPaise(discount_paise)}</dd>
                    </div>
                  )}
                  <div>
                    <dt>Shipping</dt>
                    <dd>{shipping_paise > 0 ? formatPaise(shipping_paise) : "Free"}</dd>
                  </div>
                </>
              )}
              <div className="total">
                <dt>{isCod ? "To pay on delivery" : "Paid"}</dt>
                <dd>{total}</dd>
              </div>
            </dl>

            <dl className="thanks-facts">
              {address && (
                <div>
                  <dt>Delivering to</dt>
                  <dd>
                    {address.name}
                    <br />
                    {address.text}
                    <br />
                    {address.phone}
                  </dd>
                </div>
              )}
              <div>
                <dt>Payment</dt>
                <dd>{isCod ? "Cash on Delivery" : "Online payment"}</dd>
              </div>
              {placedAt && (
                <div>
                  <dt>Ordered on</dt>
                  <dd>
                    {new Date(placedAt).toLocaleDateString("en-IN", {
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                      timeZone: "Asia/Kolkata",
                    })}
                  </dd>
                </div>
              )}
            </dl>
          </aside>
        </div>
      </main>

      <Footer />
    </>
  );
}
