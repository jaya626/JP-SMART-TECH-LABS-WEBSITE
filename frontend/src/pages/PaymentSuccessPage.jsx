
import { Link } from "react-router-dom";
import Navbar from "../components/layout/Navbar";
import Footer from "../components/layout/Footer";
import "../styles/payment-success.css";

function PaymentSuccessPage() {
  // Mock payment details for frontend preview
  const order = {
    orderId: "JP-ORD-2026-001",
    transactionId: "TXN-JP-928374",
    amount: 2499,
    paymentMethod: "UPI",
    date: new Date().toLocaleDateString("en-IN"),
  };

  return (
    <>
      <Navbar />

      <main className="payment-result-page success-page">
        <div className="payment-result-card">
          <div className="success-icon">
            <svg viewBox="0 0 52 52" aria-hidden="true">
              <circle cx="26" cy="26" r="24" />
              <path d="M14 27 L22 35 L39 17" />
            </svg>
          </div>

          <span className="result-brand">JP SMART TECH LABS</span>

          <h1>Payment Successful!</h1>

          <p className="result-description">
            Thank you for your order. Your payment has been
            successfully completed.
          </p>

          <div className="success-status">
            <span className="status-dot"></span>
            Payment Completed
          </div>

          <div className="order-details">
            <div className="order-details-heading">
              <h2>Order Details</h2>
              <span>DEMO</span>
            </div>

            <div className="order-detail-row">
              <span>Order ID</span>
              <strong>{order.orderId}</strong>
            </div>

            <div className="order-detail-row">
              <span>Transaction ID</span>
              <strong>{order.transactionId}</strong>
            </div>

            <div className="order-detail-row">
              <span>Payment Method</span>
              <strong>{order.paymentMethod}</strong>
            </div>

            <div className="order-detail-row">
              <span>Payment Date</span>
              <strong>{order.date}</strong>
            </div>

            <div className="order-total-row">
              <span>Amount Paid</span>
              <strong>
                ₹{order.amount.toLocaleString("en-IN")}
              </strong>
            </div>
          </div>

          <p className="success-note">
            This is a frontend demonstration. Your actual order
            confirmation will be available after backend integration.
          </p>

          <div className="result-actions">
            <Link to="/shop" className="result-primary-btn">
              Continue Shopping
            </Link>

            <Link to="/" className="result-secondary-btn">
              Back to Home
            </Link>
          </div>
        </div>
      </main>

      <Footer />
    </>
  );
}

export default PaymentSuccessPage;

