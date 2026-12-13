
import { useLocation } from "react-router-dom";

const pageDetails = {
  "/seller/products": ["My Products", "Add, edit and manage your store products."],
  "/seller/categories": ["Categories", "Organize your products into categories."],
  "/seller/coupons": ["Coupon Code", "Create and manage promotional offers."],
  "/seller/inbox": ["Inbox", "Communicate with your customers."],
  "/seller/orders": ["Order Management", "Manage and process customer orders."],
  "/seller/inventory": ["Inventory Management", "Monitor your available stock."],
  "/seller/analytics": ["Sales & Analytics", "Track your store performance."],
  "/seller/payments": ["Payments & Payouts", "Manage your earnings and settlements."],
  "/seller/settings": ["Account Settings", "Manage your seller account."],
  "/seller/reviews": ["Reviews", "View and respond to customer feedback."],
  "/seller/custom-studio": ["Custom Studio Management", "Manage 3D printing customization requests."],
  "/seller/materials": ["Material Management", "Manage PLA, PETG, TPU and PVA materials."]
};

const SellerModulePlaceholder = () => {
  const location = useLocation();
  const [title, description] =
    pageDetails[location.pathname] || ["Seller Module", "Manage your store."];

  return (
    <section style={{
      minHeight: "350px",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      textAlign: "center",
      padding: "30px",
      background: "var(--jp-surface)",
      borderRadius: "18px",
      border: "1px solid var(--jp-border)"
    }}>
      <h2 style={{ color: "var(--jp-heading)", fontSize: "25px" }}>
        {title}
      </h2>

      <p style={{ color: "var(--jp-muted)", fontSize: "13px" }}>
        {description}
      </p>

      <span style={{
        marginTop: "15px",
        padding: "9px 16px",
        borderRadius: "20px",
        background: "rgba(255, 176, 0, 0.14)",
        color: "var(--jp-accent-text)",
        fontSize: "11px",
        fontWeight: "700"
      }}>
        MODULE UNDER DEVELOPMENT
      </span>
    </section>
  );
};

export default SellerModulePlaceholder;
