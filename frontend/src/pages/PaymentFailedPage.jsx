
import { Link } from "react-router-dom";
import Navbar from "../components/layout/Navbar";
import Footer from "../components/layout/Footer";
import "../styles/payment-failed.css";

function PaymentFailedPage() {
  // Mock payment details for frontend preview
  const payment = {
    transactionId: "TXN-JP-928374",
    amount: 2499,
    reason: "Payment could not be completed.",
  };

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

          <h1>Payment Failed</h1>

          <p className="result-description">
            Unfortunately, we couldn't complete your payment.
            Don't worry â€” you can try again.
          </p>

          <div className="failed-status">
            <span className="failed-status-dot"></span>
            Payment Unsuccessful
          </div>

          <div className="order-details">
            <div className="order-details-heading">
              <h2>Payment Details</h2>
              <span>DEMO</span>
            </div>

            <div className="order-detail-row">
              <span>Transaction ID</span>
              <strong>{payment.transactionId}</strong>
            </div>

            <div className="order-detail-row">
              <span>Amount Attempted</span>
              <strong>
                ₹{payment.amount.toLocaleString("en-IN")}
              </strong>
            </div>

            <div className="order-detail-row">
              <span>Status</span>
              <strong className="failed-text">Failed</strong>
            </div>
          </div>

          <div className="failed-reason">
            <strong>What happened?</strong>
            <p>{payment.reason}</p>
            <p>
              If money was deducted, your bank or payment provider
              may take some time to update the transaction status.
              Please verify the transaction before trying again.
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

