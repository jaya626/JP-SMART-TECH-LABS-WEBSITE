import {
  Package,
  Truck,
  CheckCircle,
  Heart,
  ArrowUpRight,
  ArrowRight,
  Clock,
  UserRound
} from "lucide-react";

const statistics = [
  {
    title: "Total Orders",
    value: "12",
    icon: Package,
    description: "All your orders",
    color: "purple"
  },
  {
    title: "Active Orders",
    value: "03",
    icon: Truck,
    description: "Currently processing",
    color: "orange"
  },
  {
    title: "Completed",
    value: "09",
    icon: CheckCircle,
    description: "Successfully delivered",
    color: "green"
  },
  {
    title: "Wishlist Items",
    value: "05",
    icon: Heart,
    description: "Saved products",
    color: "pink"
  }
];

const recentOrders = [
  {
    id: "#JP10245",
    product: "3D Printed Prototype",
    date: "25 Nov 2026",
    amount: "₹2,500",
    status: "Delivered"
  },
  {
    id: "#JP10244",
    product: "PLA Filament - 1.75mm",
    date: "23 Nov 2026",
    amount: "₹850",
    status: "Processing"
  },
  {
    id: "#JP10243",
    product: "Custom 3D Model",
    date: "20 Nov 2026",
    amount: "₹1,800",
    status: "Shipped"
  }
];

const AccountOverview = ({ onNavigate }) => {
  return (
    <div className="account-overview">

      <section className="account-welcome-section">
        <div>
          <span className="account-welcome-label">
            CUSTOMER DASHBOARD
          </span>

          <h2>Hello, Customer 👋</h2>

          <p>
            Welcome back to JP SMART TECH LABS.
            Manage your orders, profile and saved products
            from one place.
          </p>

          <button
            className="account-welcome-button"
            onClick={() => onNavigate("orders")}
          >
            View My Orders <ArrowRight size={16} />
          </button>
        </div>

        <div className="account-welcome-icon">
          <Package size={48} />
        </div>
      </section>

      <section className="account-stats-grid">
        {statistics.map((item) => {
          const Icon = item.icon;

          return (
            <div className="account-stat-card" key={item.title}>
              <div className={`account-stat-icon ${item.color}`}>
                <Icon size={22} />
              </div>

              <div className="account-stat-info">
                <span>{item.title}</span>
                <h3>{item.value}</h3>
                <p>{item.description}</p>
              </div>

              <ArrowUpRight
                size={17}
                className="account-stat-arrow"
              />
            </div>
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

            <button onClick={() => onNavigate("orders")}>
              View All <ArrowRight size={15} />
            </button>
          </div>

          <div className="account-orders-list">
            {recentOrders.map((order) => (
              <div className="account-order-row" key={order.id}>

                <div className="account-order-product-icon">
                  <Package size={21} />
                </div>

                <div className="account-order-details">
                  <strong>{order.product}</strong>
                  <span>
                    {order.id} · {order.date}
                  </span>
                </div>

                <div className="account-order-right">
                  <strong>{order.amount}</strong>

                  <span className={`order-status ${order.status.toLowerCase()}`}>
                    {order.status}
                  </span>
                </div>

              </div>
            ))}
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

          <div className="account-profile-avatar">C</div>

          <h3 className="account-profile-name">
            Customer Name
          </h3>

          <p className="account-profile-email">
            customer@example.com
          </p>

          <div className="account-profile-divider" />

          <div className="account-profile-info">
            <span>Account Type</span>
            <strong>Customer</strong>
          </div>

          <div className="account-profile-info">
            <span>Member Since</span>
            <strong>2026</strong>
          </div>

          <button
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

        <button onClick={() => onNavigate("orders")}>
          Track Orders
        </button>
      </section>

    </div>
  );
};

export default AccountOverview;
