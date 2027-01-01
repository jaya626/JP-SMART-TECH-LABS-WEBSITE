import { Link } from "react-router-dom";
import {
  Bell,
  House,
  ShoppingBag,
  ShoppingCart,
  MessageCircle,
  LayoutDashboard,
  UserRound,
  Package,
  PenTool,
  MapPin,
  Heart,
  ShieldCheck,
  LogOut,
  X,
  ChevronRight
} from "lucide-react";
import { whatsappLink } from "../../data/contact";
import BrandMark from "../common/BrandMark";

const menuItems = [
  { id: "overview", label: "Account Overview", icon: LayoutDashboard },
  { id: "profile", label: "My Profile", icon: UserRound },
  { id: "orders", label: "My Orders", icon: Package },
  { id: "requests", label: "My Requests", icon: PenTool },
  { id: "addresses", label: "My Addresses", icon: MapPin },
  { id: "wishlist", label: "My Wishlist", icon: Heart },
  { id: "notifications", label: "Notifications", icon: Bell },
];

// Support chat on WhatsApp
const SUPPORT_WHATSAPP_URL = whatsappLink("Hello JP Smart Tech Labs, I need help with my account.");

const shopLinks = [
  { to: "/", label: "Go to Home", icon: House },
  { to: "/shop", label: "Go to Shop", icon: ShoppingBag },
  { to: "/wishlist", label: "Wishlist", icon: Heart, countKey: "wishlist" },
  { to: "/cart", label: "Cart", icon: ShoppingCart, countKey: "cart" },
];

const AccountSidebar = ({
  activeSection,
  onNavigate,
  isOpen,
  onClose,
  wishlistCount = 0,
  cartCount = 0,
}) => {
  const counts = { wishlist: wishlistCount, cart: cartCount };

  const handleNavigation = (id) => {
    onNavigate(id);
    onClose?.();
  };

  return (
    <>
      {isOpen && (
        <div
          className="account-sidebar-overlay"
          onClick={onClose}
        />
      )}

      <aside className={`account-sidebar ${isOpen ? "sidebar-open" : ""}`}>

        <div className="account-sidebar-brand">
          <div className="account-brand-logo"><BrandMark size={40} /></div>

          <div className="account-brand-text">
            <h2>JP SMART</h2>
            <span>TECH LABS</span>
          </div>

          <button
            type="button"
            className="sidebar-close"
            onClick={onClose}
            aria-label="Close sidebar"
          >
            <X size={21} />
          </button>
        </div>

        <div className="account-sidebar-divider" />

        <div className="account-menu-heading">
          CUSTOMER MENU
        </div>

        <nav className="account-navigation">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;

            return (
              <button
                type="button"
                key={item.id}
                aria-current={isActive ? "page" : undefined}
                className={`account-nav-item ${isActive ? "active" : ""}`}
                onClick={() => handleNavigation(item.id)}
              >
                <Icon size={19} strokeWidth={2} />

                <span>{item.label}</span>

                {isActive && (
                  <ChevronRight
                    size={17}
                    className="account-nav-arrow"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="account-menu-heading account-menu-heading-shop">
          SHOP
        </div>

        <nav className="account-navigation" aria-label="Shop">
          {shopLinks.map((item) => {
            const Icon = item.icon;
            const count = item.countKey ? counts[item.countKey] : 0;

            return (
              <Link
                key={item.to}
                to={item.to}
                className="account-nav-item"
                onClick={onClose}
              >
                <Icon size={19} strokeWidth={2} />
                <span>{item.label}</span>
                {count > 0 && (
                  <span className="account-nav-count">
                    {count > 99 ? "99+" : count}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="account-sidebar-bottom">

          <div className="account-help-card">
            <div className="account-help-icon">
              <ShieldCheck size={21} />
            </div>

            <h4>Need Assistance?</h4>

            <p>
              We're here to help with your orders and account.
            </p>

            <a
              href={SUPPORT_WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="account-whatsapp-link"
              aria-label="Contact support on WhatsApp (opens in a new tab)"
            >
              <MessageCircle size={16} />
              Contact Support
            </a>
          </div>

          <button
            type="button"
            className="account-logout-button"
            onClick={() => handleNavigation("logout")}
          >
            <LogOut size={19} />
            <span>Logout</span>
          </button>

        </div>
      </aside>
    </>
  );
};

export default AccountSidebar;


