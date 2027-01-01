import { useEffect, useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { BadgePercent, Building2, Palette, Receipt, Truck } from "lucide-react";

import Navbar from "../components/layout/Navbar";
import Footer from "../components/layout/Footer";
import BulkOrderForm, { BULK_MIN_QUANTITY } from "../components/quote/BulkOrderForm";
import { useGstInvoices, useProduct } from "../queries/catalog";

import "../styles/quote.css";
import { CONTACT_WHATSAPP, WHATSAPP_NUMBER } from "../data/contact";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const BENEFITS = [
  { icon: BadgePercent, title: "Bulk pricing", text: "Lower prices per piece as the quantity grows." },
  { icon: Palette, title: "Your branding", text: "Custom colours, logos and packaging for gifts and events." },
  { icon: Receipt, title: "Invoice included", text: "Every order comes with an invoice for your records.", gstTitle: "GST invoice", gstText: "Add your GSTIN and we invoice your business." },
  { icon: Truck, title: "Delivered to you", text: "We deliver ourselves, or by courier for other cities." },
];

export default function BulkOrderPage() {
  const [searchParams] = useSearchParams();
  const gstInvoices = useGstInvoices();
  const productId = searchParams.get("product");
  // Opened from a product page: prefill that product (usually already cached).
  const isProductId = UUID_PATTERN.test(productId || "");
  const productQuery = useProduct(productId, { enabled: isProductId });
  const found = productQuery.data?.data;
  const product = useMemo(
    () => (found?.id ? { id: found.id, name: found.name } : null),
    [found?.id, found?.name]
  );
  const loadingProduct = isProductId && productQuery.isPending;

  useEffect(() => {
    document.title = "Bulk Orders | JP Smart Tech Labs";
  }, []);

  return (
    <>
      <Navbar />

      <main className="quote-page bulk-page">
        <section className="quote-page-intro">
          <span className="quote-page-eyebrow">For businesses, schools and events</span>
          <h1>
            Bulk <span>orders</span>
          </h1>
          <p>
            Need {BULK_MIN_QUANTITY} or more pieces of a product, or a custom part in volume? Tell us
            what you need and we&apos;ll send a quotation with bulk pricing. For a one-off custom
            print, use <Link to="/quote">Request a Quote</Link>.
          </p>

          <ul className="quote-page-steps">
            {BENEFITS.map(({ icon: Icon, title, text, gstTitle, gstText }) => (
              <li key={title}>
                <Icon size={20} aria-hidden="true" />
                <div>
                  <strong>{(gstInvoices && gstTitle) || title}</strong>
                  <span>{(gstInvoices && gstText) || text}</span>
                </div>
              </li>
            ))}
          </ul>

          <p className="bulk-page-note">
            <Building2 size={16} aria-hidden="true" />
            <span>
              Prefer to talk? WhatsApp us on{" "}
              <a href={CONTACT_WHATSAPP} target="_blank" rel="noopener noreferrer">
                {WHATSAPP_NUMBER}
              </a>.
            </span>
          </p>
        </section>

        <section className="quote-page-form">
          {loadingProduct ? (
            <p className="bulk-page-loading">Loading product...</p>
          ) : (
            <BulkOrderForm product={product} />
          )}
        </section>
      </main>

      <Footer />
    </>
  );
}
