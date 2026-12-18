import { Link, Navigate, useLocation } from "react-router-dom";
import Navbar from "../components/layout/Navbar";
import Footer from "../components/layout/Footer";
import "../styles/payment-success.css";
import { formatRupeeAmount } from "../utils/money";

const formatPaise = (paise) =>
  `₹${formatRupeeAmount(Number(paise || 0) / 100)}`;

// Shown after checkout places an order. The order comes from checkout in the
// page's navigation state; opened directly, it goes to the customer's orders.
function PaymentSuccessPage() {
  const { state } = useLocation();
  const order = state?.order;

  if (!order?.order_number) {
    return <Navigate to="/customer-account?section=orders" replace />;
  }

  const isCod = order.payment_method === "cod";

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

          <h1>{isCod ? "Order Placed!" : "Payment Successful!"}</h1>

          <p className="result-description">
            {isCod
              ? "Thank you for your order. Please keep the amount ready to pay when it is delivered."
              : "Thank you for your order. Your payment has been received."}
          </p>

          <div className="success-status">
            <span className="status-dot"></span>
            {isCod ? "Pay on Delivery" : "Payment Completed"}
          </div>

          <div className="order-details">
            <div className="order-details-heading">
              <h2>Order Details</h2>
            </div>

            <div className="order-detail-row">
              <span>Order Number</span>
              <strong>{order.order_number}</strong>
            </div>

            <div className="order-detail-row">
              <span>Payment Method</span>
              <strong>{isCod ? "Cash on Delivery" : "Online Payment"}</strong>
            </div>

            <div className="order-detail-row">
              <span>Order Date</span>
              <strong>{new Date().toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</strong>
            </div>

            <div className="order-total-row">
              <span>{isCod ? "Amount to Pay" : "Amount Paid"}</span>
              <strong>{formatPaise(order.total_paise)}</strong>
            </div>
          </div>

          <p className="success-note">
            You can follow your order&apos;s progress in My Orders.
          </p>

          <div className="result-actions">
            <Link to="/customer-account?section=orders" className="result-primary-btn">
              View My Orders
            </Link>

            <Link to="/shop" className="result-secondary-btn">
              Continue Shopping
            </Link>
          </div>
        </div>
      </main>

      <Footer />
    </>
  );
}

export default PaymentSuccessPage;
