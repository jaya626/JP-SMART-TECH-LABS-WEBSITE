
import { Link, useLocation } from "react-router-dom";
import { useEffect } from "react";
import "./Footer.css";

const quickLinks = [
  { label: "Home", path: "/" },
  { label: "Shop", path: "/shop" },
  { label: "Our Services", path: "/services" },
  { label: "Materials", path: "/materials" },
  { label: "Contact Us", path: "/contact" },
];

const productLinks = [
  { label: "Custom Enclosures", path: "/shop" },
  { label: "Mounting Brackets", path: "/shop" },
  { label: "Sensor Housings", path: "/shop" },
  { label: "Gear Kits", path: "/shop" },
];

const supportLinks = [
  { label: "My Account", path: "/customer-account" },
  { label: "My Orders", path: "/customer-account?section=orders" },
  { label: "Wishlist", path: "/wishlist" },
  { label: "Shopping Cart", path: "/cart" },
  { label: "Contact Support", path: "/contact" },
];

function Footer() {
  const currentYear = new Date().getFullYear();
  const location = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [location.pathname]);

  return (
    <footer className="site-footer">
      <div className="footer-container">

        {/* MAIN FOOTER CONTENT */}
        <div className="footer-main">

          {/* BRAND INFORMATION */}
          <div className="footer-brand">
            <Link to="/" className="footer-brand-link">
              <img className="footer-brand-logo" src="/images/g.png" alt="JP Smart Tech Labs" />
            </Link>

            <p className="footer-description">
              Turning innovative ideas into practical solutions through
              precision engineering, smart technology and custom-built
              products.
            </p>

            <Link to="/contact" className="footer-contact-btn">
              Let's Work Together
              <span aria-hidden="true"></span>
            </Link>
            
          </div>

          {/* QUICK LINKS */}
          <div className="footer-column">
            <h3>Quick Links</h3>

            <ul>
              {quickLinks.map((item) => (
                <li key={item.label}>
                  <Link to={item.path} onClick={() => setTimeout(() => window.scrollTo({ top: 0, behavior: "smooth" }), 100)}>{item.label}</Link>
                </li>
              ))}
            </ul>
          </div>

          {/* PRODUCT CATEGORIES */}
          <div className="footer-column">
            <h3>Our Products</h3>

            <ul>
              {productLinks.map((item) => (
                <li key={item.label}>
                  <Link to={item.path} onClick={() => setTimeout(() => window.scrollTo({ top: 0, behavior: "smooth" }), 100)}>{item.label}</Link>
                </li>
              ))}
            </ul>
          </div>

          {/* CUSTOMER SUPPORT */}
          <div className="footer-column">
            <h3>Customer Support</h3>

            <ul>
              {supportLinks.map((item) => (
                <li key={item.label}>
                  <Link to={item.path} onClick={() => setTimeout(() => window.scrollTo({ top: 0, behavior: "smooth" }), 100)}>{item.label}</Link>
                </li>
              ))}
            </ul>
          </div>

        </div>

        {/* BOTTOM FOOTER */}
        <div className="footer-bottom">
          <p>
            {currentYear} JP Smart Tech Labs. All rights reserved.
          </p>

          <div className="footer-tagline-social"><p className="footer-tagline">
            Designed with precision. Built for possibilities.
          </p><div className="footer-social-links"><a href="https://wa.me/918600635597" target="_blank" rel="noopener noreferrer" aria-label="WhatsApp" title="WhatsApp"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12.04 2a9.94 9.94 0 0 0-8.52 15.05L2 22l5.12-1.35A10 10 0 1 0 12.04 2Zm0 18.1a8.1 8.1 0 0 1-4.13-1.13l-.3-.18-3.05.8.82-2.97-.2-.32A8.1 8.1 0 1 1 12.04 20.1Zm4.45-6.07c-.24-.12-1.44-.71-1.67-.79-.22-.08-.39-.12-.55.12-.17.25-.64.79-.78.95-.15.17-.29.19-.54.06-.24-.12-1.03-.38-1.96-1.2-.72-.64-1.21-1.43-1.35-1.68-.15-.25-.02-.38.11-.5.11-.11.24-.29.36-.43.12-.14.16-.25.24-.41.08-.16.04-.3-.02-.43-.06-.12-.55-1.33-.75-1.82-.2-.48-.4-.41-.55-.42h-.47c-.16 0-.43.06-.66.3-.22.25-.86.84-.86 2.04s.88 2.37 1 2.53c.12.17 1.72 2.62 4.17 3.68.58.25 1.04.41 1.4.52.58.19 1.11.16 1.53.1.47-.07 1.44-.59 1.65-1.16.2-.58.2-1.07.14-1.17-.06-.1-.22-.16-.47-.29Z"/></svg></a><a href="https://www.instagram.com/jp_smart_tech_/" target="_blank" rel="noopener noreferrer" aria-label="Instagram" title="Instagram"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="18" cy="6" r="1" fill="currentColor" stroke="none"/></svg></a></div>
          <Link to="/terms-and-conditions" className="footer-terms-link">Terms &amp; Conditions</Link></div>

          <Link to="/" className="footer-back-to-top">
            Back to Home 
          </Link>
        </div>

      </div>
    </footer>
  );
}

export default Footer;











