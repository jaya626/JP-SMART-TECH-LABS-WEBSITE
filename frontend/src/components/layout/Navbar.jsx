
import { useEffect, useRef, useState } from "react";
import useShopCountsStore from "../../store/shopCountsStore";
import useAuthSession from "../../hooks/useAuthSession";
import { usesSellerPortal } from "../../services/api";
import { logoutUser } from "../../services/authService";
import { NavLink, Link, useLocation, useNavigate } from "react-router-dom";
import ThemeToggle from "../common/ThemeToggle";
import BrandLogo from "../common/BrandLogo";
import CustomerNotifications from "../account/CustomerNotifications";
import TopBar from "./TopBar";
import LogoutConfirm from "../common/LogoutConfirm";
import "./Navbar.css";

// Pages that need a signed-in account; logging out there returns home.
const PROTECTED_PREFIXES = ["/customer-account", "/cart", "/wishlist", "/seller", "/checkout"];

// Profile menu links for each signed-in role.
const accountLinks = {
  customer: [
    { label: "My Account", to: "/customer-account" },
    { label: "My Orders", to: "/customer-account?section=orders" },
    { label: "My Addresses", to: "/customer-account?section=addresses" },
    { label: "My Wishlist", to: "/wishlist" },
  ],
  seller: [
    { label: "Seller Dashboard", to: "/seller/dashboard" },
    { label: "Orders", to: "/seller/orders" },
  ],
};

const navigation = [
  { name: "Home", path: "/" },
  { name: "Shop", path: "/shop" },
  { name: "Our services", path: "/services" },
  { name: "Materials", path: "/materials" },
  { name: "Gallery", path: "/gallery" },
  { name: "Contact", path: "/contact" },
];

function HeartIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z" />
    </svg>
  );
}

function CartIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 3h2l2.2 12.2a2 2 0 0 0 2 1.6h8.9a2 2 0 0 0 2-1.6L22 7H6" />
      <circle cx="10" cy="21" r="1" />
      <circle cx="18" cy="21" r="1" />
    </svg>
  );
}

function UserIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </svg>
  );
}

function MenuIcon({ open }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={open ? "menu-icon open" : "menu-icon"}
      aria-hidden="true"
    >
      {open ? (
        <>
          <path d="M6 6l12 12" />
          <path d="M18 6L6 18" />
        </>
      ) : (
        <>
          <path d="M4 7h16" />
          <path d="M4 12h16" />
          <path d="M4 17h16" />
        </>
      )}
    </svg>
  );
}

function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const profileRef = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();

  // Re-renders on login, logout and token refresh.
  const session = useAuthSession();
  const userRole = session?.profile?.role;
  const isSignedIn = Boolean(session);
  const displayName =
    session?.profile?.full_name?.trim() ||
    session?.user?.email?.split("@")[0] ||
    "Account";
  const displayEmail = session?.profile?.email || session?.user?.email || "";
  const initial = displayName.charAt(0).toUpperCase();
  const menuLinks = accountLinks[usesSellerPortal(userRole) ? "seller" : userRole] || [];

  // Live counts for the signed-in customer (0 for guests and sellers).
  const cartCount = useShopCountsStore((state) => state.cartCount);
  const wishlistCount = useShopCountsStore((state) => state.wishlistCount);
  const refreshCounts = useShopCountsStore((state) => state.refresh);
  const sessionUserId = session?.user?.id;

  // Signed in: the account's counts. Signed out: the guest cart's count.
  useEffect(() => {
    refreshCounts();
  }, [refreshCounts, sessionUserId]);

  // Close the profile menu on an outside click or Escape.
  useEffect(() => {
    if (!profileOpen) return undefined;

    const onPointerDown = (event) => {
      if (profileRef.current && !profileRef.current.contains(event.target)) {
        setProfileOpen(false);
      }
    };

    const onKeyDown = (event) => {
      if (event.key === "Escape") setProfileOpen(false);
    };

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [profileOpen]);

  const closeMenus = () => {
    setMenuOpen(false);
    setProfileOpen(false);
  };

  // The top bar scrolls away; then the navbar moves up to the very top.
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Scrolling the page closes the account menu. A few pixels are allowed, so
  // a slightly moving finger does not close it at once.
  useEffect(() => {
    if (!profileOpen) return undefined;
    const openedAt = window.scrollY;
    const onScroll = () => {
      if (Math.abs(window.scrollY - openedAt) > 8) setProfileOpen(false);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [profileOpen]);

  const [searchText, setSearchText] = useState("");
  const submitSearch = (event) => {
    event.preventDefault();
    const query = searchText.trim();
    closeMenus();
    navigate(query ? `/shop?q=${encodeURIComponent(query)}` : "/shop");
  };

  const toggleProfile = () => {
    setProfileOpen((previous) => !previous);
    setMenuOpen(false);
  };

  const toggleMenu = () => {
    setMenuOpen((previous) => !previous);
    setProfileOpen(false);
  };

  const askLogout = () => {
    setConfirmLogout(true);
    setProfileOpen(false);
  };

  const handleLogout = async () => {
    if (isLoggingOut) return;

    setIsLoggingOut(true);

    try {
      // Always clears the local session, even if the server call fails.
      await logoutUser();
    } finally {
      setIsLoggingOut(false);
      setConfirmLogout(false);
      closeMenus();

      if (PROTECTED_PREFIXES.some((path) => location.pathname.startsWith(path))) {
        navigate("/", { replace: true });
      }
    }
  };

  return (
    <>
    <TopBar />
    <header className={`navbar ${scrolled ? "is-scrolled" : ""}`}>
      <div className="navbar-container">

        {/* BRAND - JP MARK + NAME */}
        <Link
          to="/"
          className="navbar-brand"
          onClick={closeMenus}
          aria-label="JP Smart Tech Labs home"
        >
          <BrandLogo />
        </Link>

        {/* NAVIGATION */}
        <nav
          className={`navbar-links ${menuOpen ? "open" : ""}`}
          aria-label="Main navigation"
        >
          {navigation.map((item) => (
            <NavLink
              key={item.name}
              to={item.path}
              end={item.path === "/"}
              className={({ isActive }) =>
                `nav-link ${isActive ? "active" : ""}`
              }
              onClick={closeMenus}
            >
              {item.name}
            </NavLink>
          ))}

          {/* Shown inside the mobile menu only */}
          <NavLink
            to="/about"
            className={({ isActive }) => `nav-link nav-link-about ${isActive ? "active" : ""}`}
            onClick={closeMenus}
          >
            About us
          </NavLink>

          <NavLink
            to="/bulk-order"
            className={({ isActive }) => `nav-link nav-link-bulk ${isActive ? "active" : ""}`}
            onClick={closeMenus}
          >
            Bulk order
          </NavLink>

          {/* On small phones the wishlist icon moves into the menu */}
          <NavLink
            to="/wishlist"
            className={({ isActive }) => `nav-link nav-link-wishlist ${isActive ? "active" : ""}`}
            onClick={closeMenus}
          >
            Wishlist{wishlistCount > 0 ? ` (${wishlistCount > 99 ? "99+" : wishlistCount})` : ""}
          </NavLink>
        </nav>

        {/* PRODUCT SEARCH (wide screens; the shop has its own) */}
        <form className="navbar-search" role="search" onSubmit={submitSearch}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            type="search"
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            placeholder="Search products, materials..."
            aria-label="Search products"
          />
        </form>

        {/* ACTION ICONS */}
        <div className="navbar-actions">

          {/* BULK ORDER */}
          <Link to="/bulk-order" className="navbar-bulk-btn" aria-label="Bulk order" onClick={closeMenus}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M3 7.5 12 3l9 4.5-9 4.5-9-4.5Z" />
              <path d="m3 12 9 4.5 9-4.5" />
              <path d="m3 16.5 9 4.5 9-4.5" />
            </svg>
            <span>Bulk order</span>
          </Link>

          <ThemeToggle className="navbar-theme-toggle" />

          {/* WISHLIST */}
          <Link
            to="/wishlist"
            className="navbar-icon navbar-wishlist"
            aria-label={`Wishlist, ${wishlistCount} items`}
            title="Wishlist"
            onClick={closeMenus}
          >
            <HeartIcon />

            {wishlistCount > 0 && (
              <span className="icon-count">
                {wishlistCount > 99 ? "99+" : wishlistCount}
              </span>
            )}
          </Link>

          {/* CART */}
          <Link
            to="/cart"
            className="navbar-icon"
            aria-label={`Shopping cart, ${cartCount} items`}
            title="Shopping cart"
            onClick={closeMenus}
          >
            <CartIcon />

            {cartCount > 0 && (
              <span className="icon-count">
                {cartCount > 99 ? "99+" : cartCount}
              </span>
            )}
          </Link>

          <CustomerNotifications buttonClassName="navbar-icon navbar-bell" />

          {/* PROFILE */}
          <div className="profile-wrapper" ref={profileRef}>
            <button
              type="button"
              className={`navbar-icon profile-button ${
                profileOpen ? "selected" : ""
              } ${isSignedIn ? "signed-in" : ""}`}
              onClick={toggleProfile}
              aria-label={
                isSignedIn
                  ? `Account menu for ${displayName}`
                  : "Open account menu"
              }
              aria-expanded={profileOpen}
              aria-haspopup="menu"
              aria-controls="navbar-profile-menu"
              title={isSignedIn ? displayName : "My Account"}
            >
              {isSignedIn ? (
                <span className="profile-initial" aria-hidden="true">
                  {initial}
                </span>
              ) : (
                <UserIcon />
              )}
            </button>

            {profileOpen && (
              <div
                className="profile-dropdown"
                id="navbar-profile-menu"
                role="menu"
              >
                {isSignedIn ? (
                  <>
                    <div className="profile-dropdown-header profile-dropdown-user">
                      <span className="profile-dropdown-avatar" aria-hidden="true">
                        {initial}
                      </span>

                      <div>
                        <span className="profile-welcome">{displayName}</span>
                        <p>
                          {displayEmail ||
                            (usesSellerPortal(userRole) ? "Seller account" : "Customer account")}
                        </p>
                      </div>
                    </div>

                    {menuLinks.map((item) => (
                      <Link
                        key={item.to}
                        to={item.to}
                        className="profile-menu-item"
                        role="menuitem"
                        onClick={closeMenus}
                      >
                        <span>{item.label}</span>
                        <span className="menu-arrow" aria-hidden="true">→</span>
                      </Link>
                    ))}

                    <div className="profile-dropdown-divider" />

                    <button
                      type="button"
                      className="profile-menu-item profile-logout-item"
                      role="menuitem"
                      onClick={askLogout}
                      disabled={isLoggingOut}
                    >
                      <span>{isLoggingOut ? "Logging out..." : "Log Out"}</span>
                      <span className="menu-arrow" aria-hidden="true">→</span>
                    </button>
                  </>
                ) : (
                  <>
                    <div className="profile-dropdown-header">
                      <span className="profile-welcome">Welcome to JP</span>
                      <p>Log in to manage your account and orders</p>
                    </div>

                    {/* The navbar's Log in always leads to the account page.
                        Pages that need an account (cart, checkout, wishlist,
                        reviews, quotes) send their own return address. */}
                    <Link
                      to="/login"
                      className="profile-menu-item"
                      role="menuitem"
                      onClick={closeMenus}
                    >
                      <span>Log In</span>
                      <span className="menu-arrow" aria-hidden="true">→</span>
                    </Link>

                    <Link
                      to="/register"
                      className="profile-menu-item"
                      role="menuitem"
                      onClick={closeMenus}
                    >
                      <span>Create Account</span>
                      <span className="menu-arrow" aria-hidden="true">→</span>
                    </Link>
                  </>
                )}
              </div>
            )}
          </div>

          {/* MOBILE MENU */}
          <button
            type="button"
            className={`menu-toggle ${menuOpen ? "active" : ""}`}
            onClick={toggleMenu}
            aria-label={menuOpen ? "Close navigation" : "Open navigation"}
            aria-expanded={menuOpen}
          >
            <MenuIcon open={menuOpen} />
          </button>

        </div>
      </div>
    </header>
    <LogoutConfirm
      open={confirmLogout}
      busy={isLoggingOut}
      onCancel={() => setConfirmLogout(false)}
      onConfirm={handleLogout}
    />
    </>
  );
}

export default Navbar;


