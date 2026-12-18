import { Link } from "react-router-dom";
import {
  Package,
  Truck,
  CheckCircle,
  Heart,
  ArrowUpRight,
  ArrowRight,
  Clock,
  UserRound,
  ShoppingBag,
  ShoppingCart,
  MapPin,
} from "lucide-react";

import {
  ACTIVE_ORDER_STATUSES,
  formatPaise,
  formatOrderDate,
  statusLabel,
  orderTitle,
  orderNumber,
} from "../../utils/orderFormat";

const pad = (value) => String(value).padStart(2, "0");

const AccountOverview = ({
  profile,
  displayName: givenName,
  orders = [],
  ordersLoading,
  ordersError,
  wishlistCount = 0,
  cartCount = 0,
  onNavigate,
}) => {
  const displayName = givenName || profile?.full_name?.trim() || "Customer";
  // "MADHANRAJ V" -> "Madhanraj"
  const first = displayName.split(" ")[0];
  const firstName = first === first.toUpperCase() ? first.charAt(0) + first.slice(1).toLowerCase() : first;

  const activeOrders = orders.filter((order) =>
    ACTIVE_ORDER_STATUSES.includes(order.status)
  ).length;
  const completedOrders = orders.filter((order) => order.status === "delivered").length;
  const recentOrders = orders.slice(0, 3);
  const loadingValue = ordersLoading ? "…" : null;

  const statistics = [
    {
      title: "Total Orders",
      value: loadingValue ?? pad(orders.length),
      icon: Package,
      description: "All your orders",
      color: "purple",
      onClick: () => onNavigate("orders"),
    },
    {
      title: "Active Orders",
      value: loadingValue ?? pad(activeOrders),
      icon: Truck,
      description: "Currently processing",
      color: "orange",
      onClick: () => onNavigate("orders"),
    },
    {
      title: "Completed",
      value: loadingValue ?? pad(completedOrders),
      icon: CheckCircle,
      description: "Successfully delivered",
      color: "green",
      onClick: () => onNavigate("orders"),
    },
    {
      title: "Wishlist Items",
      value: pad(wishlistCount),
      icon: Heart,
      description: "Saved products",
      color: "pink",
      onClick: () => onNavigate("wishlist"),
    },
  ];

  return (
    <div className="account-overview">

      <section className="account-welcome-section">
        <div>
          <span className="account-welcome-label">CUSTOMER DASHBOARD</span>

          <h2>Hello, {firstName} 👋</h2>

          <p>
            Welcome back to JP SMART TECH LABS.
            Manage your orders, profile and saved products
            from one place.
          </p>

          <div className="account-welcome-actions">
            <Link to="/shop" className="account-welcome-button">
              <ShoppingBag size={16} /> Go to Shop
            </Link>

            <button
              type="button"
              className="account-welcome-button secondary"
              onClick={() => onNavigate("orders")}
            >
              View My Orders <ArrowRight size={16} />
            </button>
          </div>
        </div>

        <div className="account-welcome-icon">
          <Package size={48} />
        </div>
      </section>

      {/* QUICK LINKS */}
      <section className="account-quick-links" aria-label="Shortcuts">
        <Link to="/shop" className="account-quick-link">
          <ShoppingBag size={20} />
          <div>
            <strong>Shop</strong>
            <span>Browse all products</span>
          </div>
          <ArrowRight size={16} />
        </Link>

        <Link to="/wishlist" className="account-quick-link">
          <Heart size={20} />
          <div>
            <strong>Wishlist</strong>
            <span>
              {wishlistCount} saved {wishlistCount === 1 ? "item" : "items"}
            </span>
          </div>
          <ArrowRight size={16} />
        </Link>

        <Link to="/cart" className="account-quick-link">
          <ShoppingCart size={20} />
          <div>
            <strong>Cart</strong>
            <span>
              {cartCount} {cartCount === 1 ? "item" : "items"} in cart
            </span>
          </div>
          <ArrowRight size={16} />
        </Link>

        <button
          type="button"
          className="account-quick-link"
          onClick={() => onNavigate("addresses")}
        >
          <MapPin size={20} />
          <div>
            <strong>Addresses</strong>
            <span>Manage delivery locations</span>
          </div>
          <ArrowRight size={16} />
        </button>
      </section>

      <section className="account-stats-grid">
        {statistics.map((item) => {
          const Icon = item.icon;

          return (
            <button
              type="button"
              className="account-stat-card"
              key={item.title}
              onClick={item.onClick}
            >
              <div className={`account-stat-icon ${item.color}`}>
                <Icon size={22} />
              </div>

              <div className="account-stat-info">
                <span>{item.title}</span>
                <h3>{item.value}</h3>
                <p>{item.description}</p>
              </div>

              <ArrowUpRight size={17} className="account-stat-arrow" />
            </button>
          );
        })}
      </section>

      <section className="account-overview-bottom">

        <div className="account-recent-orders">
          <div className="account-section-heading">
            <div>
              <h3>Recent Orders</h3>
              <p>Track your latest purchases</p>
            </div>

            <button type="button" onClick={() => onNavigate("orders")}>
              View All <ArrowRight size={15} />
            </button>
          </div>

          <div className="account-orders-list">
            {ordersLoading ? (
              <p className="account-orders-empty">Loading your orders...</p>
            ) : ordersError ? (
              <p className="account-orders-empty">{ordersError}</p>
            ) : recentOrders.length === 0 ? (
              <div className="account-orders-empty">
                <p>You haven't placed any orders yet.</p>
                <Link to="/shop" className="account-link-button">
                  Start Shopping <ArrowRight size={15} />
                </Link>
              </div>
            ) : (
              recentOrders.map((order) => (
                <div className="account-order-row" key={order.id}>
                  <div className="account-order-product-icon">
                    <Package size={21} />
                  </div>

                  <div className="account-order-details">
                    <strong>{orderTitle(order)}</strong>
                    <span>
                      {orderNumber(order)} · {formatOrderDate(order.placed_at)}
                    </span>
                  </div>

                  <div className="account-order-right">
                    <strong>{formatPaise(order.total_paise)}</strong>
                    <span className={`order-status ${order.status}`}>
                      {statusLabel(order.status)}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="account-profile-summary">
          <div className="account-section-heading">
            <div>
              <h3>My Profile</h3>
              <p>Your account information</p>
            </div>

            <UserRound size={20} />
          </div>

          <div className="account-profile-avatar">
            {displayName.charAt(0).toUpperCase()}
          </div>

          <h3 className="account-profile-name">{displayName}</h3>

          <p className="account-profile-email">{profile?.email || ""}</p>

          <div className="account-profile-divider" />

          <div className="account-profile-info">
            <span>Account Type</span>
            <strong>Customer</strong>
          </div>

          <div className="account-profile-info">
            <span>Member Since</span>
            <strong>
              {profile?.created_at
                ? new Date(profile.created_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata",
                    month: "short",
                    year: "numeric",
                  })
                : "—"}
            </strong>
          </div>

          <button
            type="button"
            className="account-edit-profile"
            onClick={() => onNavigate("profile")}
          >
            Edit Profile <ArrowRight size={16} />
          </button>
        </div>

      </section>

      <section className="account-activity-card">
        <div className="account-activity-icon">
          <Clock size={21} />
        </div>

        <div>
          <h3>Stay Updated!</h3>
          <p>
            Keep track of your orders and get the latest
            updates about your purchases.
          </p>
        </div>

        <button type="button" onClick={() => onNavigate("orders")}>
          Track Orders
        </button>
      </section>

    </div>
  );
};

export default AccountOverview;
