import { Link, Navigate, useLocation } from "react-router-dom";
import Navbar from "../components/layout/Navbar";
import Footer from "../components/layout/Footer";
import "../styles/payment-failed.css";
import { CONTACT_WHATSAPP } from "../data/contact";
import { formatRupeeAmount } from "../utils/money";

const formatPaise = (paise) =>
  `₹${formatRupeeAmount(Number(paise || 0) / 100)}`;

const SUPPORT_WHATSAPP = CONTACT_WHATSAPP;

// Shown when an online payment went through Razorpay but could not be
// confirmed. Opened directly (no payment details), it goes back to the cart.
function PaymentFailedPage() {
  const { state } = useLocation();

  if (!state?.orderNumber) {
    return <Navigate to="/cart" replace />;
  }

  return (
    <>
      <Navbar />

      <main className="payment-result-page failed-page">
        <div className="payment-result-card failed-card">
          <div className="failed-icon">
            <svg viewBox="0 0 52 52" aria-hidden="true">
              <circle cx="26" cy="26" r="24" />
              <path d="M18 18 L34 34 M34 18 L18 34" />
            </svg>
          </div>

          <span className="result-brand">JP SMART TECH LABS</span>

          <h1>Payment Not Confirmed</h1>

          <p className="result-description">
            We could not confirm your payment. Don&apos;t worry &mdash; your cart is still saved.
          </p>

          <div className="failed-status">
            <span className="failed-status-dot"></span>
            Payment Unconfirmed
          </div>

          <div className="order-details">
            <div className="order-details-heading">
              <h2>Payment Details</h2>
            </div>

            <div className="order-detail-row">
              <span>Order Number</span>
              <strong>{state.orderNumber}</strong>
            </div>

            {state.totalPaise ? (
              <div className="order-detail-row">
                <span>Amount</span>
                <strong>{formatPaise(state.totalPaise)}</strong>
              </div>
            ) : null}

            <div className="order-detail-row">
              <span>Status</span>
              <strong className="failed-text">Not confirmed</strong>
            </div>
          </div>

          <div className="failed-reason">
            <strong>What happened?</strong>
            <p>{state.reason || "The payment could not be completed."}</p>
            <p>
              If money was deducted, please{" "}
              <a href={SUPPORT_WHATSAPP} target="_blank" rel="noreferrer">contact us on WhatsApp</a>{" "}
              with your order number before paying again. Failed payments are usually
              returned by your bank within a few working days.
            </p>
          </div>

          <div className="result-actions">
            <Link to="/checkout" className="failed-primary-btn">
              Try Again
            </Link>

            <Link to="/cart" className="failed-secondary-btn">
              Return to Cart
            </Link>

            <Link to="/" className="failed-home-link">
              Back to Home
            </Link>
          </div>
        </div>
      </main>

      <Footer />
    </>
  );
}

export default PaymentFailedPage;
