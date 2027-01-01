import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { PenTool, ShoppingBag } from "lucide-react";

import Navbar from "../components/layout/Navbar";
import Footer from "../components/layout/Footer";
import BulkCustom from "../components/bulk/BulkCustom";
import BulkProducts from "../components/bulk/BulkProducts";
import { BULK_MIN_QUANTITY } from "../components/bulk/bulkOrder";
import { CONTACT_WHATSAPP, WHATSAPP_NUMBER } from "../data/contact";

import "../styles/bulk-order.css";

const DIVISIONS = [
  { to: "/bulk-order", icon: ShoppingBag, title: "Shop products", text: "Choose from our shop and get the bulk offer" },
  { to: "/bulk-order/custom", icon: PenTool, title: "Customised products", text: "Upload a design, describe it, or send a photo or video" },
];

// /bulk-order: shop products in bulk. /bulk-order/custom: made to the customer's design.
export default function BulkOrderPage() {
  const { pathname } = useLocation();
  const custom = pathname.replace(/\/$/, "") === "/bulk-order/custom";

  useEffect(() => {
    document.title = `${custom ? "Customised Bulk Orders" : "Bulk Orders"} | JP Smart Tech Labs`;
  }, [custom]);

  return (
    <>
      <Navbar />

      <main className="bulk-page">
        <header className="bulk-head">
          <div>
            <h1>Bulk orders</h1>
            <p>
              {BULK_MIN_QUANTITY} pieces or more, for businesses, schools and events. Send your request and we reply
              with a quotation. Prefer to talk? WhatsApp{" "}
              <a href={CONTACT_WHATSAPP} target="_blank" rel="noopener noreferrer">{WHATSAPP_NUMBER}</a>.
            </p>
          </div>

          <nav className="bulk-divisions" aria-label="Kind of bulk order">
            {DIVISIONS.map(({ to, icon: Icon, title, text }) => {
              const active = (to === "/bulk-order/custom") === custom;
              return (
                <Link key={to} to={to} className={active ? "active" : ""} aria-current={active ? "page" : undefined}>
                  <Icon size={22} aria-hidden="true" />
                  <span><strong>{title}</strong><small>{text}</small></span>
                </Link>
              );
            })}
          </nav>
        </header>

        {custom ? <BulkCustom /> : <BulkProducts />}
      </main>

      <Footer />
    </>
  );
}
