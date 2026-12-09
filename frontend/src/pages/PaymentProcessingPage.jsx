
import { Link, Navigate, useLocation } from "react-router-dom";
import Navbar from "../components/layout/Navbar";
import Footer from "../components/layout/Footer";
import "../styles/payment-processing.css";

// Only meaningful while a payment is running; opened directly, go to checkout.
function PaymentProcessingPage() {
  const { state } = useLocation();
  if (!state?.processing) return <Navigate to="/checkout" replace />;

  return (
    <>
      <Navbar />

      <main className="payment-processing-page">
        <div className="processing-card">
          <div className="processing-animation">
            <div className="processing-ring"></div>
            <div className="processing-inner">
              <span>JP</span>
            </div>
          </div>

          <p className="processing-label">JP SMART TECH LABS</p>

          <h1>Processing Your Payment</h1>

          <p className="processing-description">
            Please wait while we process your payment.
            This may take a few moments.
          </p>

          <div className="processing-status">
            <span className="processing-dot"></span>
            Payment is being processed
          </div>

          <div className="processing-warning">
            <span>!</span>
            <p>
              Please don't refresh this page or press the back
              button while payment is being processed.
            </p>
          </div>

          <Link to="/checkout" className="processing-back-link">
            Return to Checkout
          </Link>
        </div>
      </main>

      <Footer />
    </>
  );
}

export default PaymentProcessingPage;
