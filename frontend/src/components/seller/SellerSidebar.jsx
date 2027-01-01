
import { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  Package,
  Shapes,
  TicketPercent,
  MessageSquare,
  ShoppingBag,
  Boxes,
  ChartNoAxesCombined,
  Wallet,
  Settings,
  Star,
  Store,
  House,
  Printer,
  X,
  LogOut,
} from "lucide-react";

import { logoutUser } from "../../services/authService";
import useSellerIdentity from "../../hooks/useSellerIdentity";
import LogoutConfirm from "../common/LogoutConfirm";
import BrandMark from "../common/BrandMark";

const SellerSidebar = ({ isOpen, closeSidebar }) => {
  const navigate = useNavigate();
  const seller = useSellerIdentity();

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  // Ask first, the same as the customer logout.
  const askLogout = (event) => {
    event.preventDefault();
    setConfirmOpen(true);
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logoutUser();
    } finally {
      setLoggingOut(false);
      setConfirmOpen(false);
      navigate("/login", { replace: true });
    }
  };

  const menuItems = [
    {
      name: "Dashboard Overview",
      path: "/seller/dashboard",
      icon: LayoutDashboard,
    },
    {
      name: "My Products",
      path: "/seller/products",
      icon: Package,
    },
    {
      name: "Categories",
      path: "/seller/categories",
      icon: Shapes,
    },
    {
      name: "Coupon Code",
      path: "/seller/coupons",
      icon: TicketPercent,
    },
    {
      name: "Inbox",
      path: "/seller/inbox",
      icon: MessageSquare,
    },
    {
      name: "Order Management",
      path: "/seller/orders",
      icon: ShoppingBag,
    },
    {
      name: "Inventory Management",
      path: "/seller/inventory",
      icon: Boxes,
    },
    {
      name: "Sales & Analytics",
      path: "/seller/analytics",
      icon: ChartNoAxesCombined,
    },
    {
      name: "Payments & Payouts",
      path: "/seller/payments",
      icon: Wallet,
    },
    {
      name: "Account Settings",
      path: "/seller/settings",
      icon: Settings,
    },
    {
      name: "Reviews",
      path: "/seller/reviews",
      icon: Star,
    },
  ];

  return (
    <>
      {/* MOBILE OVERLAY */}
      {isOpen && (
        <div
          className="seller-sidebar-overlay"
          onClick={closeSidebar}
        />
      )}

      <aside
        className={`seller-sidebar ${
          isOpen ? "sidebar-open" : ""
        }`}
      >
        {/* HEADER */}

        <div className="seller-sidebar-header">
          <div className="seller-brand">
            <div className="seller-brand-icon"><BrandMark size={40} /></div>

            <div className="seller-brand-text">
              <h2>JP SMART</h2>
              <span>TECH LABS</span>
            </div>
          </div>

          <button
            className="seller-close-btn"
            onClick={closeSidebar}
            aria-label="Close sidebar"
          >
            <X size={21} />
          </button>
        </div>

        <div className="seller-panel-label">
          SELLER PANEL
        </div>

        {/* NAVIGATION */}

        <nav className="seller-navigation">

          {/* MAIN MENU */}

          {menuItems.map((item) => {
            const Icon = item.icon;

            return (
              <NavLink
                key={item.path}
                to={item.path}
                onClick={closeSidebar}
                className={({ isActive }) =>
                  `seller-nav-link ${
                    isActive ? "active" : ""
                  }`
                }
              >
                <Icon size={19} strokeWidth={1.8} />
                <span>{item.name}</span>
              </NavLink>
            );
          })}

          {/* CUSTOM STUDIO MANAGEMENT */}

          <NavLink
            to="/seller/custom-studio"
            onClick={closeSidebar}
            className={({ isActive }) =>
              `seller-nav-link ${
                isActive ? "active" : ""
              }`
            }
          >
            <Printer size={19} strokeWidth={1.8} />
            <span>Custom Studio Management</span>
          </NavLink>

          {/* STORE MANAGEMENT - SINGLE MENU ITEM */}

          <NavLink
            to="/seller/store-management"
            onClick={closeSidebar}
            className={({ isActive }) =>
              `seller-nav-link ${
                isActive ? "active" : ""
              }`
            }
          >
            <Store size={19} strokeWidth={1.8} />
            <span>Store Management</span>
          </NavLink>

          {/* BACK TO THE WEBSITE */}

          <div className="seller-panel-label seller-website-label">
            WEBSITE
          </div>

          <Link to="/" onClick={closeSidebar} className="seller-nav-link">
            <House size={19} strokeWidth={1.8} />
            <span>Go to Home</span>
          </Link>

          <Link to="/shop" onClick={closeSidebar} className="seller-nav-link">
            <ShoppingBag size={19} strokeWidth={1.8} />
            <span>Go to Shop</span>
          </Link>

        </nav>

        {/* FOOTER */}

        <div className="seller-sidebar-footer">
          <div className="seller-profile-mini">
            <div className="seller-avatar">{seller.initials}</div>

            <div className="seller-profile-info">
              <strong>{seller.name}</strong>
              <span>{seller.email || seller.roleLabel}</span>
            </div>
          </div>

          <NavLink
            to="/login"
            className="seller-logout"
            onClick={askLogout}
          >
            <LogOut size={18} />
            <span>Logout</span>
          </NavLink>
        </div>

      </aside>

      <LogoutConfirm
        open={confirmOpen}
        busy={loggingOut}
        accountLabel="the seller panel"
        onCancel={() => setConfirmOpen(false)}
        onConfirm={handleLogout}
      />
    </>
  );
};

export default SellerSidebar;
