import { useEffect } from "react";
import { useLocation } from "react-router-dom";

const SITE = "JP Smart Tech Labs";
// The one public address of the site. Search engines and link previews are
// always pointed here, whichever domain the page was opened on.
const SITE_URL = "https://www.jpsmarttechlabs.com";
const DEFAULT_DESCRIPTION =
  "Custom 3D printing, smart products and automation solutions designed and built to order in India.";

// Search listings for the main pages: the exact title and description, with
// nothing added. Keep "/" the same as the tags in index.html.
export const SEO_PAGES = {
  "/": {
    title: "JP Smart Tech Labs",
    description:
      "Precision 3D printing, engineering prototyping & bulk parts in Coimbatore. Upload STL/CAD files 24/7 for instant quotes in PLA, PETG, ABS, Nylon & Resin.",
  },
  "/services": {
    title: "3D Model Printing & Prototyping | JP Smart Tech Labs",
    description:
      "Custom CAD/STL 3D printing down to 0.12 mm resolution, R&D engineering prototyping, DfAM design checks, and bulk batch orders (20+ units) in Coimbatore.",
  },
  "/shop": {
    title: "Buy Custom 3D Printed Products Online | JP Smart Tech Labs",
    description:
      "Shop 3D printed moon lamps, photo lithophanes, desk organizers, spiral vases, keychains & FPV drone guards. Personalized designs with zero minimum order.",
  },
  "/materials": {
    title: "3D Printing Materials: PLA, PETG, ABS, TPU, Nylon & Resin",
    description:
      "Compare strength, heat resistance, flexibility & UV durability across PLA, PETG, ABS, TPU, Nylon, and Resin for your custom 3D printing project.",
  },
  "/gallery": {
    title: "3D Printing Gallery & Prototypes | JP Smart Tech Labs",
    description:
      "Explore custom 3D printed engineering prototypes, architectural models, lithophane lamps, and functional parts printed by JP Smart Tech Labs in Coimbatore.",
  },
  "/contact": {
    title: "Contact JP Smart Tech Labs | 3D Printing in Coimbatore",
    description:
      "Contact JP Smart Tech Labs in Othakkalmandapam, Coimbatore for custom 3D printing & bulk quotes. Call 9 AM–6 PM or upload STL files online 24/7.",
  },
};

// Title and description for the other pages. Pages that load their own data
// (such as a product) can still set a more specific title afterwards.
const PAGES = [
  ["/customize", "Customize Your 3D Print", "Upload an STL file, choose material, colour and infill, and get an instant 3D printing estimate."],
  ["/bulk-order", "Bulk Orders", "Bulk 3D printing and product orders from 20 pieces, with business pricing and a bill for every order."],
  ["/bulk-order/custom", "Customised Bulk Orders", "Custom 3D printed products in bulk, from 20 pieces: upload a design, describe your idea, or send a photo or video."],
  ["/quote", "Get a Quote", "Request a quote for custom 3D printing and automation projects."],
  ["/about", "About Us", "Meet JP Smart Tech Labs: innovate, build, automate."],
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
  ["/add-phone", "Add Phone Number"],
  ["/unsubscribe", "Stop Offer Emails"],
  ["/seller", "Seller Dashboard"],
  ["/services/", "Our Services"],
  ["/product/", "Product"],
  ["/payment-", "Payment"],
];

const find = (path) =>
  PAGES.find(([route]) => route === path) ||
  PAGES.find(([route]) => route.length > 1 && path.startsWith(route));

export function getPageMeta(pathname) {
  if (Object.hasOwn(SEO_PAGES, pathname)) return SEO_PAGES[pathname];
  const match = find(pathname);
  return {
    title: match ? `${match[1]} | ${SITE}` : SITE,
    description: match?.[2] || DEFAULT_DESCRIPTION,
  };
}

function RouteMeta() {
  const { pathname } = useLocation();

  useEffect(() => {
    const { title, description } = getPageMeta(pathname);
    document.title = title;

    const meta = document.querySelector('meta[name="description"]');
    if (meta) meta.setAttribute("content", description);

    const canonical = document.querySelector('link[rel="canonical"]');
    if (canonical) canonical.setAttribute("href", `${SITE_URL}${pathname}`);

    const ogUrl = document.querySelector('meta[property="og:url"]');
    if (ogUrl) ogUrl.setAttribute("content", `${SITE_URL}${pathname}`);
  }, [pathname]);

  return null;
}

export default RouteMeta;
