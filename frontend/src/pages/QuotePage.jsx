import { useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Clock3, FileUp, MessageCircle } from "lucide-react";

import Navbar from "../components/layout/Navbar";
import Footer from "../components/layout/Footer";
import QuoteRequestForm from "../components/quote/QuoteRequestForm";

import { CONTACT_WHATSAPP, WHATSAPP_NUMBER } from "../data/contact";

import "../styles/quote.css";

const KNOWN_SERVICES = ["3d-model-printing", "3d-printed-products", "engineering-prototyping"];

const STEPS = [
  { icon: FileUp, title: "Send your idea", text: "Fill in the form. Photos, videos, 3D files and G-code all help." },
  { icon: Clock3, title: "We review it", text: "We check the design, material and print time." },
  { icon: MessageCircle, title: "Get your price", text: "The quotation appears in My Requests and we email you." },
];

export default function QuotePage() {
  const [searchParams] = useSearchParams();
  const requested = searchParams.get("service");
  const service = KNOWN_SERVICES.includes(requested) ? requested : undefined;

  useEffect(() => {
    document.title = "Request a Quotation | JP Smart Tech Labs";
  }, []);

  return (
    <>
      <Navbar />

      <main className="quote-page">
        <header className="quote-page-intro">
          <h1>Request a quotation</h1>
          <p>Tell us about your project and we reply with a price. It is free and you can decide later.</p>
        </header>

        <div className="quote-page-columns">
          <section className="quote-page-form" aria-label="Project details">
            <QuoteRequestForm defaults={service ? { service } : {}} />
          </section>

          <aside className="quote-page-side">
            <div>
              <h2>What happens next</h2>
              <ol className="quote-page-steps">
                {STEPS.map(({ icon: Icon, title, text }) => (
                  <li key={title}>
                    <Icon size={20} aria-hidden="true" />
                    <div>
                      <strong>{title}</strong>
                      <span>{text}</span>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
            <div className="quote-page-links">
              <p>Have an STL file? <Link to="/customize">See a price now</Link></p>
              <p>20 pieces or more? <Link to="/bulk-order">Order in bulk</Link></p>
              <p>
                Prefer to talk? WhatsApp{" "}
                <a href={CONTACT_WHATSAPP} target="_blank" rel="noopener noreferrer">{WHATSAPP_NUMBER}</a>
              </p>
            </div>
          </aside>
        </div>
      </main>

      <Footer />
    </>
  );
}
