import { useEffect } from "react";
import { useLocation } from "react-router-dom";

const SITE = "JP Smart Tech Labs";
// The one public address of the site. Search engines and link previews are
// always pointed here, whichever domain the page was opened on.
const SITE_URL = "https://www.jpsmarttechlabs.com";
const DEFAULT_DESCRIPTION =
  "Custom 3D printing, smart products and automation solutions designed and built to order in India.";

// Title and description for each page. Pages that load their own data
// (such as a product) can still set a more specific title afterwards.
const PAGES = [
  ["/", "Custom 3D Printing, Smart Products & Automation", DEFAULT_DESCRIPTION],
  ["/shop", "Shop 3D Printed Products", "Shop precision 3D printed parts, kits and smart products made in India."],
  ["/customize", "Customize Your 3D Print", "Upload an STL file, choose material, colour and infill, and get an instant 3D printing estimate."],
  ["/bulk-order", "Bulk Orders", "Bulk 3D printing and product orders from 20 pieces, with business pricing and an invoice for every order."],
  ["/services", "Our Services", "3D printing, prototyping, product design and automation services."],
  ["/materials", "3D Printing Materials", "Compare PLA, ABS, PETG, Nylon, TPU and Resin for your 3D prints."],
  ["/gallery", "Project Gallery", "See 3D printed projects and products made by JP Smart Tech Labs."],
  ["/quote", "Get a Quote", "Request a quote for custom 3D printing and automation projects."],
  ["/about", "About Us", "Meet JP Smart Tech Labs: innovate, build, automate."],
  ["/contact", "Contact Us", "Contact JP Smart Tech Labs for orders, quotes and support."],
  ["/privacy-policy", "Privacy Policy", "How JP Smart Tech Labs collects, uses and protects your data."],
  ["/terms-and-conditions", "Terms & Conditions", "Terms for orders, payments, delivery and returns."],
  ["/cart", "Your Cart"],
  ["/wishlist", "Your Wishlist"],
  ["/checkout", "Checkout"],
  ["/customer-account", "My Account"],
  ["/login", "Log In"],
  ["/register", "Create Account"],
  ["/forgot-password", "Forgot Password"],
  ["/reset-password", "Reset Password"],
  ["/verify-email", "Verify Email"],
  ["/seller", "Seller Dashboard"],
  ["/services/", "Our Services"],
  ["/product/", "Product"],
  ["/payment-", "Payment"],
];

const find = (path) =>
  PAGES.find(([route]) => route === path) ||
  PAGES.find(([route]) => route.length > 1 && path.startsWith(route));

function RouteMeta() {
  const { pathname } = useLocation();

  useEffect(() => {
    const match = find(pathname);
    document.title = match ? `${match[1]} | ${SITE}` : SITE;

    const meta = document.querySelector('meta[name="description"]');
    if (meta) meta.setAttribute("content", match?.[2] || DEFAULT_DESCRIPTION);

    const canonical = document.querySelector('link[rel="canonical"]');
    if (canonical) canonical.setAttribute("href", `${SITE_URL}${pathname}`);

    const ogUrl = document.querySelector('meta[property="og:url"]');
    if (ogUrl) ogUrl.setAttribute("content", `${SITE_URL}${pathname}`);
  }, [pathname]);

  return null;
}

export default RouteMeta;
