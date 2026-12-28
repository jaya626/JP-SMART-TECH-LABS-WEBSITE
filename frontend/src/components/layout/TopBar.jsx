import { Link } from "react-router-dom";
import { MessageCircle, Phone, Layers, Flame } from "lucide-react";
import { useGstInvoices } from "../../queries/catalog";
import { CONTACT_PHONE, CONTACT_PHONE_LINK, CONTACT_WHATSAPP } from "../../data/contact";

// Thin charcoal strip above the navbar: bulk orders, custom prints and
// the two ways to reach the workshop. Scrolls away with the page.
function TopBar() {
  const gstInvoices = useGstInvoices();

  return (
    <div className="site-topbar">
      <div className="site-topbar-inner">
        <Link to="/bulk-order" className="topbar-item">
          <Layers size={14} aria-hidden="true" />
          Bulk orders from 20 pieces, with {gstInvoices ? "GST invoices" : "business pricing"}
        </Link>

        <Link to="/customize" className="topbar-item topbar-center">
          <Flame size={14} aria-hidden="true" />
          Live 3D print farm: order custom prints
        </Link>

        <div className="topbar-contact">
          <a href={CONTACT_PHONE_LINK} className="topbar-item">
            <Phone size={14} aria-hidden="true" />
            {CONTACT_PHONE}
          </a>
          <a href={CONTACT_WHATSAPP} className="topbar-whatsapp" target="_blank" rel="noopener noreferrer">
            <MessageCircle size={14} aria-hidden="true" />
            WhatsApp us
          </a>
        </div>
      </div>
    </div>
  );
}

export default TopBar;
