import { Link } from "react-router-dom";
import Navbar from "../components/layout/Navbar";
import Footer from "../components/layout/Footer";
import useDocumentTitle from "../hooks/useDocumentTitle";
import "../styles/payment-failed.css";

function NotFoundPage() {
  useDocumentTitle("Page Not Found");
  return (
    <>
      <Navbar />

      <main className="payment-result-page failed-page">
        <div className="payment-result-card failed-card">
          <span className="result-brand">JP SMART TECH LABS</span>

          <h1>Page Not Found</h1>

          <p className="result-description">
            The page you are looking for does not exist or has moved.
          </p>

          <div className="result-actions">
            <Link to="/" className="failed-primary-btn">
              Back to Home
            </Link>

            <Link to="/shop" className="failed-secondary-btn">
              Browse the Shop
            </Link>
          </div>
        </div>
      </main>

      <Footer />
    </>
  );
}

export default NotFoundPage;
