import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUp, Mail, MapPin, Phone } from "lucide-react";

import { getCategories } from "../../services/categoryService";
import "./Footer.css";
import {
  CONTACT_CITY,
  CONTACT_EMAIL,
  CONTACT_PHONE,
  CONTACT_PHONE_LINK,
  CONTACT_WHATSAPP,
  SOCIAL_LINKS,
  WHATSAPP_NUMBER,
} from "../../data/contact";
import SocialIcon from "../common/SocialIcon";


const quickLinks = [
  { label: "Home", path: "/" },
  { label: "About us", path: "/about" },
  { label: "Shop", path: "/shop" },
  { label: "Our services", path: "/services" },
  { label: "Materials", path: "/materials" },
  { label: "Gallery", path: "/gallery" },
  { label: "Contact us", path: "/contact" },
];

const serviceLinks = [
  { label: "Request a quote", path: "/quote" },
  { label: "Bulk orders (20+)", path: "/bulk-order" },
  { label: "Price your print", path: "/customize" },
  { label: "3D model printing", path: "/services/3d-model-printing" },
  { label: "Engineering prototyping", path: "/services/engineering-prototyping" },
];

const supportLinks = [
  { label: "My account", path: "/customer-account" },
  { label: "My orders", path: "/customer-account?section=orders" },
  { label: "My requests", path: "/customer-account?section=requests" },
  { label: "Wishlist", path: "/wishlist" },
  { label: "Shopping cart", path: "/cart" },
];

const MAX_CATEGORY_LINKS = 5;

function FooterColumn({ title, links }) {
  return (
    <nav className="footer-column" aria-label={title}>
      <h3>{title}</h3>
      <ul>
        {links.map((item) => (
          <li key={item.path + item.label}>
            <Link to={item.path}>{item.label}</Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function Footer() {
  const currentYear = new Date().getFullYear();
  const [categoryLinks, setCategoryLinks] = useState([]);

  // Real shop categories (the API caches this list), so the links always
  // open a filtered shop page.
  useEffect(() => {
    let active = true;

    getCategories()
      .then((response) => {
        if (!active) return;
        const list = Array.isArray(response?.data) ? response.data : [];
        setCategoryLinks(
          list.slice(0, MAX_CATEGORY_LINKS).map((category) => ({
            label: category.name,
            path: `/shop?category=${encodeURIComponent(category.slug)}`,
          }))
        );
      })
      .catch(() => {
        // The column falls back to "All Products".
      });

    return () => {
      active = false;
    };
  }, []);

  const scrollToTop = () => window.scrollTo({ top: 0, behavior: "smooth" });

  return (
    <>
    <section className="footer-join" aria-labelledby="footer-join-title">
      <div className="footer-join-inner">
        <div>
          <h2 id="footer-join-title">Join the JP Smart Tech Labs family</h2>
          <p>New products, print tips and workshop updates, on the channels you already use.</p>
        </div>

        <ul className="footer-join-social" aria-label="Follow us">
          {SOCIAL_LINKS.filter((link) => link.id !== "whatsapp").map((link) => (
            <li key={link.id}>
              <a href={link.href} target="_blank" rel="noopener noreferrer" aria-label={link.label} title={link.label}>
                <SocialIcon id={link.id} size={20} />
              </a>
            </li>
          ))}
        </ul>

        <a className="footer-join-whatsapp" href={CONTACT_WHATSAPP} target="_blank" rel="noopener noreferrer">
          <SocialIcon id="whatsapp" size={26} />
          <span>
            <strong>Join on WhatsApp</strong>
            <small>For custom quotes: {WHATSAPP_NUMBER}</small>
          </span>
        </a>
      </div>
    </section>

    <footer className="site-footer">
      <div className="footer-container">
        <div className="footer-main">
          {/* BRAND AND CONTACT */}
          <div className="footer-brand">
            <Link to="/" className="footer-brand-link" aria-label="JP SMART TECH LABS home">
              <img className="footer-brand-logo" src="/brand/jp-logo-full.webp" alt="JP SMART TECH LABS - Innovate, Build, Automate" width="240" height="139" loading="lazy" decoding="async" />
            </Link>

            <p className="footer-description">
              Custom 3D printing, smart products and automation,
              designed and made to order in our Coimbatore workshop.
            </p>

            <ul className="footer-contact-list">
              <li>
                <Mail size={15} aria-hidden="true" />
                <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
              </li>
              <li>
                <Phone size={15} aria-hidden="true" />
                <a href={CONTACT_PHONE_LINK}>{CONTACT_PHONE}</a>
              </li>
              <li>
                <MapPin size={15} aria-hidden="true" />
                <span>{CONTACT_CITY}</span>
              </li>
            </ul>
          </div>

          <FooterColumn title="Explore" links={quickLinks} />

          <FooterColumn
            title="Shop by category"
            links={[...categoryLinks, { label: "All products", path: "/shop" }]}
          />

          <FooterColumn title="Services" links={serviceLinks} />

          <FooterColumn title="Your account" links={supportLinks} />
        </div>

        {/* BOTTOM BAR */}
        <div className="footer-bottom">
          <p className="footer-copyright">
            © {currentYear} JP SMART TECH LABS. All rights reserved.
          </p>

          <div className="footer-social-links">
            {SOCIAL_LINKS.map((link) => (
              <a
                key={link.id}
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={link.label}
                title={link.label}
              >
                <SocialIcon id={link.id} size={18} />
              </a>
            ))}
          </div>

          <nav className="footer-legal-links" aria-label="Legal">
            <Link to="/privacy-policy">Privacy policy</Link>
            <Link to="/terms-and-conditions">Terms and conditions</Link>
          </nav>

          <button type="button" className="footer-back-to-top" onClick={scrollToTop}>
            Back to top <ArrowUp size={13} aria-hidden="true" />
          </button>
        </div>
      </div>
    </footer>
    </>
  );
}

export default Footer;
