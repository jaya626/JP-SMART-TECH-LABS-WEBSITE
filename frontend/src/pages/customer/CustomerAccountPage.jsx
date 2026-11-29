import { useState } from "react";
import {
  Menu,
  Bell,
  ChevronDown,
  LayoutDashboard,
  LogOut,
  CheckCircle,
  Package,
  UserRound,
  ShieldCheck
} from "lucide-react";

import AccountSidebar from "../../components/account/AccountSidebar";
import AccountOverview from "../../components/account/AccountOverview";
import ProfileSection from "../../components/account/ProfileSection";
import OrdersSection from "../../components/account/OrdersSection";
import AddressSection from "../../components/account/AddressSection";
import WishlistSection from "../../components/account/WishlistSection";
import SecuritySection from "../../components/account/SecuritySection";
import "./CustomerAccount.css";

const sectionTitles = {
  overview: "Account Overview",
  profile: "My Profile",
  orders: "My Orders",
  addresses: "My Addresses",
  wishlist: "My Wishlist",
  security: "Account Security",
};

const CustomerAccountPage = () => {
  const [activeSection, setActiveSection] = useState("overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [hasUnreadNotifications, setHasUnreadNotifications] = useState(true);

  const handleNavigation = (section) => {
    if (section === "logout") {
      setShowLogoutModal(true);
      return;
    }

    setActiveSection(section);
  };

  return (
    <div className="customer-account-layout">

      {/* SIDEBAR */}
      <AccountSidebar
        activeSection={activeSection}
        onNavigate={handleNavigation}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      {/* MAIN CONTENT */}
      <main className="customer-account-main">

        {/* TOP HEADER */}
        <header className="account-topbar">

          <div className="account-topbar-left">

            <button
              className="account-mobile-menu"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={23} />
            </button>

            <div>
              <span className="account-breadcrumb">
                Customer Account / Dashboard
              </span>

              <h1>{sectionTitles[activeSection]}</h1>
            </div>

          </div>

          <div className="account-topbar-right">

            <div className="account-dropdown-wrapper">
 <button
  type="button"
  className="account-notification-button"
  aria-label="Notifications"
  aria-expanded={showNotifications}
  onClick={(e) => {
    e.preventDefault();
    e.stopPropagation();
    setShowNotifications((previous) => !previous);
    setShowProfileMenu(false);
  }}
>
  <Bell size={20} />
  {hasUnreadNotifications && <span />}
</button>

  {showNotifications && (
    <div className="account-notification-popup">
      <CheckCircle size={20} />
      <div>
        <strong>No new notifications</strong>
        <p>You're all caught up!</p>
      </div>
    </div>
  )}
</div>
<div className="account-dropdown-wrapper">
              <button
                className="account-topbar-profile"
                onClick={() => {
                  setShowProfileMenu(!showProfileMenu);
                  setShowNotifications(false);
                }}
                aria-expanded={showProfileMenu}
                aria-label="Open customer menu"
              >
                <div className="account-avatar">C</div>

                <div className="account-topbar-user">
                  <strong>Customer</strong>
                  <span>Customer Account</span>
                </div>

                <ChevronDown size={17} />
              </button>

              {showProfileMenu && (
                <div className="account-profile-dropdown">
                  <div className="account-profile-dropdown-header">
                    <div className="account-avatar">C</div>
                    <div>
                      <strong>Customer</strong>
                      <span>Customer Account</span>
                    </div>
                  </div>

                  <button onClick={() => handleNavigation("overview")}>
                    <LayoutDashboard size={17} />
                    Account Overview
                  </button>

                  <button onClick={() => handleNavigation("profile")}>
                    <UserRound size={17} />
                    My Profile
                  </button>
                </div>
              )}
            </div>

          </div>

        </header>

        {/* PAGE CONTENT */}
        <section className="account-content">

          {activeSection === "overview" && (
            <AccountOverview onNavigate={handleNavigation} />
          )}

          {activeSection === "profile" && <ProfileSection />}
          {activeSection === "orders" && <OrdersSection />}
          {activeSection === "addresses" && <AddressSection />}
          {activeSection === "wishlist" && <WishlistSection />}

          {activeSection !== "overview" && activeSection !== "profile" && activeSection !== "orders" && activeSection !== "addresses" && activeSection !== "wishlist" && (
            <div className="account-placeholder">
              <h2>{sectionTitles[activeSection]}</h2>

              <p>
                This section will be developed in the
                upcoming steps.
              </p>
            </div>
          )}

        </section>


        {showLogoutModal && (
          <div className="customer-logout-overlay">
            <div
              className="customer-logout-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="logout-title"
            >
              <div className="customer-logout-icon">
                <LogOut size={28} />
              </div>

              <h2 id="logout-title">Confirm Logout</h2>

              <p>
                Are you sure you want to logout
                from your customer account?
              </p>

              <div className="customer-logout-actions">
                <button
                  className="logout-cancel-button"
                  onClick={() => setShowLogoutModal(false)}
                >
                  Cancel
                </button>

                <button
                  className="logout-confirm-button"
                  onClick={() => {
                    setShowLogoutModal(false);
                    window.location.href = "/";
                  }}
                >
                  <LogOut size={16} />
                  Yes, Logout
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

    </div>
  );
};

export default CustomerAccountPage;















