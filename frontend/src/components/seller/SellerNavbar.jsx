
import { useState } from "react";
import { Menu, Search, House, ShoppingBag } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";

import useSellerIdentity from "../../hooks/useSellerIdentity";
import ThemeToggle from "../common/ThemeToggle";
import SellerNotifications from "./SellerNotifications";

const pageTitles = {
  "/seller/dashboard": "Dashboard Overview",
  "/seller/products": "My Products",
  "/seller/categories": "Categories",
  "/seller/coupons": "Coupon Code",
  "/seller/inbox": "Inbox",
  "/seller/orders": "Order Management",
  "/seller/inventory": "Inventory Management",
  "/seller/analytics": "Sales & Analytics",
  "/seller/payments": "Payments & Payouts",
  "/seller/settings": "Account Settings",
  "/seller/reviews": "Reviews",
  "/seller/custom-studio": "Custom Studio Management",
  "/seller/store-management": "Store Management",
};

// Extra words so the page search finds a page by what it holds.
const pageKeywords = {
  "/seller/products": "items catalogue listing",
  "/seller/coupons": "discount offers promo",
  "/seller/inbox": "messages enquiries contact",
  "/seller/orders": "shipping delivery tracking",
  "/seller/inventory": "stock",
  "/seller/analytics": "sales revenue profit expenses reports",
  "/seller/payments": "payouts refunds bank",
  "/seller/settings": "profile password account notifications whatsapp mail alerts",
  "/seller/custom-studio": "custom print requests quotation",
  "/seller/store-management": "delivery zones filaments payment methods",
};

const findPage = (term) => {
  const query = term.trim().toLowerCase();
  if (!query) return null;

  return (
    Object.entries(pageTitles).find(([path, title]) =>
      `${title} ${pageKeywords[path] || ""}`.toLowerCase().includes(query)
    )?.[0] || null
  );
};

const SellerNavbar = ({ toggleSidebar }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const seller = useSellerIdentity();

  const [search, setSearch] = useState("");
  const [searchMiss, setSearchMiss] = useState(false);

  const currentTitle = pageTitles[location.pathname] || "Seller Dashboard";

  const submitSearch = (event) => {
    event.preventDefault();
    const path = findPage(search);

    if (!path) {
      setSearchMiss(true);
      return;
    }

    setSearch("");
    setSearchMiss(false);
    navigate(path);
  };

  return (
    <header className="seller-navbar">
      <div className="seller-navbar-left">
        <button
          className="seller-menu-btn"
          onClick={toggleSidebar}
          aria-label="Open navigation"
        >
          <Menu size={23} />
        </button>

        <div>
          <h1>{currentTitle}</h1>
          <p>Welcome back, {seller.name.split(" ")[0]}! Manage your store from here.</p>
        </div>
      </div>

      <div className="seller-navbar-right">
        <form className={`seller-search ${searchMiss ? "no-match" : ""}`} onSubmit={submitSearch} role="search">
          <Search size={18} />
          <input
            type="search"
            list="seller-page-list"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setSearchMiss(false);
            }}
            placeholder="Go to page..."
            aria-label="Go to a seller page"
            title={searchMiss ? "No page matches that search" : "Type a page name and press Enter"}
          />
          <datalist id="seller-page-list">
            {Object.values(pageTitles).map((title) => (
              <option key={title} value={title} />
            ))}
          </datalist>
        </form>

        <nav className="seller-site-links" aria-label="Website">
          <Link to="/" className="seller-site-link" aria-label="Go to Home" title="Go to Home">
            <House size={17} />
            <span>Home</span>
          </Link>
          <Link to="/shop" className="seller-site-link" aria-label="Go to Shop" title="Go to Shop">
            <ShoppingBag size={17} />
            <span>Shop</span>
          </Link>
        </nav>

        <ThemeToggle />

        <SellerNotifications />
      </div>
    </header>
  );
};

export default SellerNavbar;
