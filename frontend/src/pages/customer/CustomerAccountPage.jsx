
import { useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  Menu,
  Bell,
  ChevronDown,
  LayoutDashboard,
  LogOut,
  CheckCircle,
  UserRound,
} from "lucide-react";

import AccountSidebar from "../../components/account/AccountSidebar";
import AccountOverview from "../../components/account/AccountOverview";
import ProfileSection from "../../components/account/ProfileSection";
import OrdersSection from "../../components/account/OrdersSection";
import AddressSection from "../../components/account/AddressSection";
import WishlistSection from "../../components/account/WishlistSection";
import "./CustomerAccount.css";

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  "http://localhost:5000/api/v1"
).replace(/\/$/, "");

const AUTH_STORAGE_KEY = "jp_auth_session";

const sectionTitles = {
  overview: "Account Overview",
  profile: "My Profile",
  orders: "My Orders",
  addresses: "My Addresses",
  wishlist: "My Wishlist",
  security: "Account Security",
};

const CustomerAccountPage = () => {
  const navigate = useNavigate();

  const [activeSection, setActiveSection] = useState("overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [hasUnreadNotifications, setHasUnreadNotifications] =
    useState(true);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");

  // ==========================================
  // CUSTOMER NAVIGATION
  // ==========================================

  const handleNavigation = (section) => {
    if (section === "logout") {
      setLogoutError("");
      setShowLogoutModal(true);
      return;
    }

    setActiveSection(section);
    setSidebarOpen(false);
    setShowProfileMenu(false);
  };

  // ==========================================
  // CUSTOMER LOGOUT
  // ==========================================

  const handleLogout = async () => {
    if (isLoggingOut) return;

    setIsLoggingOut(true);
    setLogoutError("");

    const storedSession =
      localStorage.getItem(AUTH_STORAGE_KEY) ||
      sessionStorage.getItem(AUTH_STORAGE_KEY);

    let accessToken = null;

    try {
      if (storedSession) {
        const parsedSession = JSON.parse(storedSession);
        accessToken = parsedSession.access_token;
      }

      if (!accessToken) {
        throw new Error("Your login session was not found.");
      }

      const response = await fetch(`${API_BASE_URL}/auth/logout`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "Unable to logout. Please try again."
        );
      }

      // Remove authentication data only after successful logout.
      localStorage.removeItem(AUTH_STORAGE_KEY);
      sessionStorage.removeItem(AUTH_STORAGE_KEY);

      setShowLogoutModal(false);

      // Prevent returning to the protected dashboard.
      navigate("/", { replace: true });
    } catch (error) {
      setLogoutError(
        error.message || "Something went wrong during logout."
      );
    } finally {
      setIsLoggingOut(false);
    }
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

            {/* NOTIFICATIONS */}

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

            {/* CUSTOMER PROFILE MENU */}

            <div className="account-dropdown-wrapper">

              <button
                type="button"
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

                  <button
                    type="button"
                    onClick={() => handleNavigation("overview")}
                  >
                    <LayoutDashboard size={17} />
                    Account Overview
                  </button>

                  <button
                    type="button"
                    onClick={() => handleNavigation("profile")}
                  >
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

          {activeSection === "security" && (
            <div className="account-placeholder">
              <h2>{sectionTitles.security}</h2>

              <p>
                This section will be developed in the upcoming steps.
              </p>
            </div>
          )}

        </section>

        {/* LOGOUT CONFIRMATION MODAL */}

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

              <h2 id="logout-title">
                Confirm Logout
              </h2>

              <p>
                Are you sure you want to logout
                from your customer account?
              </p>

              {/* LOGOUT ERROR */}

              {logoutError && (
                <p
                  className="login-message"
                  role="alert"
                >
                  {logoutError}
                </p>
              )}

              {/* MODAL ACTIONS */}

              <div className="customer-logout-actions">

                <button
                  type="button"
                  className="logout-cancel-button"
                  onClick={() => {
                    setShowLogoutModal(false);
                    setLogoutError("");
                  }}
                  disabled={isLoggingOut}
                >
                  Cancel
                </button>

                <button
                  type="button"
                  className="logout-confirm-button"
                  onClick={handleLogout}
                  disabled={isLoggingOut}
                >
                  <LogOut size={16} />

                  {isLoggingOut ? "Logging out..." : "Yes, Logout"}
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
