import {
  LayoutDashboard,
  UserRound,
  Package,
  MapPin,
  Heart,
  ShieldCheck,
  LogOut,
  X,
  ChevronRight
} from "lucide-react";

const menuItems = [
  { id: "overview", label: "Account Overview", icon: LayoutDashboard },
  { id: "profile", label: "My Profile", icon: UserRound },
  { id: "orders", label: "My Orders", icon: Package },
  { id: "addresses", label: "My Addresses", icon: MapPin },
  { id: "wishlist", label: "My Wishlist", icon: Heart },
];

const AccountSidebar = ({
  activeSection,
  onNavigate,
  isOpen,
  onClose,
}) => {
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
          <div className="account-brand-logo">JP</div>

          <div className="account-brand-text">
            <h2>JP SMART</h2>
            <span>TECH LABS</span>
          </div>

          <button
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
                key={item.id}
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

        <div className="account-sidebar-bottom">

          <div className="account-help-card">
            <div className="account-help-icon">
              <ShieldCheck size={21} />
            </div>

            <h4>Need Assistance?</h4>

            <p>
              We're here to help with your orders and account.
            </p>

            <a href="mailto:jpsmarttechlabs@gmail.com">
              Contact Support
            </a>
          </div>

          <button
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


