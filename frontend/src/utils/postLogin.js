import { getHomePathForRole, usesSellerPortal } from "../services/api";

// Where to go after logging in. Pages that ask for a login (wishlist, cart,
// shop, product...) send their own address as router state: { from: location }.
// The navbar's Log In sends none, so it opens the dashboard.

const isUnder = (path, prefix) => path === prefix || path.startsWith(`${prefix}/`);

const SIGN_IN_PAGES = ["/login", "/register", "/forgot-password", "/reset-password", "/verify-email", "/auth", "/add-phone"];
const CUSTOMER_PAGES = ["/cart", "/wishlist", "/checkout", "/customer-account"];

// Only same-site paths, and never a sign-in page. Takes a router location or
// an address such as "/shop?q=lamp".
export const getSafeRedirectPath = (from) => {
  const address = typeof from === "string"
    ? from
    : typeof from?.pathname === "string" ? `${from.pathname}${from.search || ""}${from.hash || ""}` : "";

  if (!/^\/(?![/\\])/.test(address)) return null;

  const path = address.split(/[?#]/)[0];
  return SIGN_IN_PAGES.some((page) => isUnder(path, page)) ? null : address;
};

// Customers need a phone number for orders. Google does not share one, so
// an account made with Google starts without it.
export const needsPhone = (profile) => profile?.role === "customer" && !profile.phone;

export const isSellerPath = (from) =>
  isUnder((getSafeRedirectPath(from) || "").split(/[?#]/)[0], "/seller");

export const getPostLoginPath = (from, role) => {
  const address = getSafeRedirectPath(from);
  const home = getHomePathForRole(role);
  if (!address) return home;

  // Sellers have no cart or wishlist, and customers no seller pages.
  const closed = usesSellerPortal(role) ? CUSTOMER_PAGES : ["/seller"];
  const path = address.split(/[?#]/)[0];
  return closed.some((page) => isUnder(path, page)) ? home : address;
};
