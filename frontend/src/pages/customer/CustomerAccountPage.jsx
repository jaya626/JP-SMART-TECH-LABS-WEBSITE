
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";

import {
  Menu,
  Bell,
  ChevronDown,
  LayoutDashboard,
  LogOut,
  CheckCircle,
  UserRound,
  House,
  ShoppingBag,
  ShoppingCart,
  Heart,
} from "lucide-react";

import AccountSidebar from "../../components/account/AccountSidebar";
import AccountOverview from "../../components/account/AccountOverview";
import ProfileSection from "../../components/account/ProfileSection";
import OrdersSection from "../../components/account/OrdersSection";
import AddressSection from "../../components/account/AddressSection";
import WishlistSection from "../../components/account/WishlistSection";
import SecuritySection from "../../components/account/SecuritySection";
import RequestsSection from "../../components/account/RequestsSection";
import "./CustomerAccount.css";

import { logoutUser } from "../../services/authService";
import { getProfile, getOrders } from "../../services/accountService";
import { getApiErrorMessage } from "../../services/api";
import useAuthSession from "../../hooks/useAuthSession";
import useShopCountsStore from "../../store/shopCountsStore";

const sectionTitles = {
  overview: "Account Overview",
  profile: "My Profile",
  orders: "My Orders",
  requests: "My Requests",
  addresses: "My Addresses",
  wishlist: "My Wishlist",
  security: "Account Security",
};

const SECTIONS = Object.keys(sectionTitles);

const CustomerAccountPage = () => {
  const navigate = useNavigate();
  const session = useAuthSession();

  // The open section lives in the URL (?section=orders) so the navbar and
  // other pages can link straight to it, and Back/Forward work.
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedSection = searchParams.get("section");
  const activeSection = SECTIONS.includes(requestedSection)
    ? requestedSection
    : "overview";

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");

  // Profile: start from the signed-in session, then load the latest copy.
  const [profile, setProfile] = useState(() => session?.profile || null);

  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [ordersError, setOrdersError] = useState("");

  const cartCount = useShopCountsStore((state) => state.cartCount);
  const wishlistCount = useShopCountsStore((state) => state.wishlistCount);

  // Accounts without a saved name use the name on their latest delivery
  // address, then the start of their email, before "Customer".
  const displayName =
    profile?.full_name?.trim() ||
    orders.find((order) => order.shipping_address?.full_name)?.shipping_address.full_name.trim() ||
    profile?.email?.split("@")[0] ||
    "Customer";
  const initial = displayName.charAt(0).toUpperCase();

  useEffect(() => {
    let cancelled = false;

    getProfile()
      .then((latest) => {
        if (!cancelled && latest) setProfile(latest);
      })
      .catch(() => {
        // Keep the session copy; the profile form still works.
      });

    useShopCountsStore.getState().refresh({ force: true });

    return () => {
      cancelled = true;
    };
  }, []);

  const loadOrders = useCallback(async () => {
    setOrdersLoading(true);
    setOrdersError("");

    try {
      setOrders(await getOrders());
    } catch (error) {
      setOrdersError(getApiErrorMessage(error, "Unable to load your orders."));
    } finally {
      setOrdersLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  useEffect(() => {
    document.title = `${sectionTitles[activeSection]} | JP Smart Tech Labs`;
  }, [activeSection]);

  // ==========================================
  // CUSTOMER NAVIGATION
  // ==========================================

  const handleNavigation = (section) => {
    if (section === "logout") {
      setLogoutError("");
      setShowLogoutModal(true);
      setShowProfileMenu(false);
      return;
    }

    if (SECTIONS.includes(section)) {
      setSearchParams(section === "overview" ? {} : { section });
      window.scrollTo({ top: 0, behavior: "smooth" });
    }

    setSidebarOpen(false);
    setShowProfileMenu(false);
    setShowNotifications(false);
  };

  // ==========================================
  // CUSTOMER LOGOUT
  // ==========================================

  const handleLogout = async () => {
    if (isLoggingOut) return;

    setIsLoggingOut(true);
    setLogoutError("");

    try {
      // Always ends the local session, even if the server call fails
      // (for example when the access token has already expired).
      await logoutUser();

      setShowLogoutModal(false);

      // Prevent returning to the protected dashboard.
      navigate("/", { replace: true });
    } catch (error) {
      setLogoutError(
        error?.message || "Something went wrong during logout."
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
        wishlistCount={wishlistCount}
        cartCount={cartCount}
      />

      {/* MAIN CONTENT */}

      <main className="customer-account-main">

        {/* TOP HEADER */}

        <header className="account-topbar">

          <div className="account-topbar-left">

            <button
              type="button"
              className="account-mobile-menu"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={23} />
            </button>

            <div>
              <span className="account-breadcrumb">
                My Account / {sectionTitles[activeSection]}
              </span>

              <h1>{sectionTitles[activeSection]}</h1>
            </div>

          </div>

          <div className="account-topbar-right">

            {/* SHOP SHORTCUTS */}

            <nav className="account-topbar-shortcuts" aria-label="Shop shortcuts">
              <Link
                to="/"
                className="account-topbar-shop account-topbar-home"
                aria-label="Go to Home"
                title="Go to Home"
              >
                <House size={17} />
                <span>Go to Home</span>
              </Link>

              <Link to="/shop" className="account-topbar-shop">
                <ShoppingBag size={17} />
                <span>Go to Shop</span>
              </Link>

              <Link
                to="/wishlist"
                className="account-topbar-icon"
                aria-label={`Wishlist, ${wishlistCount} items`}
                title="Wishlist"
              >
                <Heart size={19} />
                {wishlistCount > 0 && (
                  <span className="account-topbar-count">
                    {wishlistCount > 99 ? "99+" : wishlistCount}
                  </span>
                )}
              </Link>

              <Link
                to="/cart"
                className="account-topbar-icon"
                aria-label={`Cart, ${cartCount} items`}
                title="Cart"
              >
                <ShoppingCart size={19} />
                {cartCount > 0 && (
                  <span className="account-topbar-count">
                    {cartCount > 99 ? "99+" : cartCount}
                  </span>
                )}
              </Link>
            </nav>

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
                <div className="account-avatar">{initial}</div>

                <div className="account-topbar-user">
                  <strong>{displayName}</strong>
                  <span>Customer Account</span>
                </div>

                <ChevronDown size={17} />
              </button>

              {showProfileMenu && (
                <div className="account-profile-dropdown">

                  <div className="account-profile-dropdown-header">

                    <div className="account-avatar">{initial}</div>

                    <div>
                      <strong>{displayName}</strong>
                      <span>{profile?.email || "Customer Account"}</span>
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

                  <button
                    type="button"
                    onClick={() => navigate("/")}
                  >
                    <House size={17} />
                    Go to Home
                  </button>

                  <button
                    type="button"
                    onClick={() => navigate("/shop")}
                  >
                    <ShoppingBag size={17} />
                    Go to Shop
                  </button>

                  <button
                    type="button"
                    onClick={() => handleNavigation("logout")}
                  >
                    <LogOut size={17} />
                    Log Out
                  </button>

                </div>
              )}

            </div>

          </div>

        </header>

        {/* PAGE CONTENT */}

        <section className="account-content">

          {activeSection === "overview" && (
            <AccountOverview
              profile={profile}
              displayName={displayName}
              orders={orders}
              ordersLoading={ordersLoading}
              ordersError={ordersError}
              wishlistCount={wishlistCount}
              cartCount={cartCount}
              onNavigate={handleNavigation}
            />
          )}

          {activeSection === "profile" && (
            <ProfileSection
              profile={profile}
              onProfileUpdated={setProfile}
              onNavigate={handleNavigation}
            />
          )}

          {activeSection === "orders" && (
            <OrdersSection
              orders={orders}
              isLoading={ordersLoading}
              error={ordersError}
              onRetry={loadOrders}
            />
          )}

          {activeSection === "requests" && <RequestsSection />}

          {activeSection === "addresses" && <AddressSection profile={profile} />}

          {activeSection === "wishlist" && <WishlistSection />}

          {activeSection === "security" && <SecuritySection />}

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
