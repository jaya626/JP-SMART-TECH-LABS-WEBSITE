import { Link } from "react-router-dom";
import { Home, ShoppingBag, Upload } from "lucide-react";

import Navbar from "../components/layout/Navbar";
import Footer from "../components/layout/Footer";
import useDocumentTitle from "../hooks/useDocumentTitle";
import useNoIndex from "../hooks/useNoIndex";
import "../styles/not-found.css";

function NotFoundPage() {
  useDocumentTitle("Page Not Found");
  useNoIndex();

  return (
    <>
      <Navbar />

      <main className="not-found-page">
        <section className="not-found-card" aria-labelledby="not-found-title">
          <p className="not-found-code" aria-hidden="true">404</p>
          <h1 id="not-found-title">This page doesn't exist</h1>
          <p className="not-found-text">
            The link may be old or mistyped. Try the shop, or price your own print.
          </p>

          <div className="not-found-actions">
            <Link to="/" className="not-found-button primary">
              <Home size={16} /> Back to home
            </Link>
            <Link to="/shop" className="not-found-button">
              <ShoppingBag size={16} /> Browse the shop
            </Link>
            <Link to="/customize" className="not-found-button">
              <Upload size={16} /> Price your print
            </Link>
          </div>
        </section>
      </main>

      <Footer />
    </>
  );
}

export default NotFoundPage;
