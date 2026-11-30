
import { Menu, Search, Bell, ChevronDown } from "lucide-react";
import { useLocation } from "react-router-dom";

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
  "/seller/materials": "Material Management"
};

const SellerNavbar = ({ toggleSidebar }) => {
  const location = useLocation();

  const currentTitle =
    pageTitles[location.pathname] || "Seller Dashboard";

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
          <p>Welcome back! Manage your store from here.</p>
        </div>
      </div>

      <div className="seller-navbar-right">
        <div className="seller-search">
          <Search size={18} />
          <input type="search" placeholder="Search here..." />
        </div>

        <button
          className="seller-notification-btn"
          aria-label="Notifications"
          onClick={() => window.location.assign("/seller/inbox")}
        >
          <Bell size={21} />
          <span className="notification-dot" />
        </button>

        <div className="seller-navbar-profile">
          <div className="seller-avatar">S</div>
          <div className="seller-navbar-profile-text">
            <strong>Seller</strong>
            <span>Store Manager</span>
          </div>
          <ChevronDown size={17} />
        </div>
      </div>
    </header>
  );
};

export default SellerNavbar;
