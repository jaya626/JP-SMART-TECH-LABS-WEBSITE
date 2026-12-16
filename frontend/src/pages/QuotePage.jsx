import { useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Clock3, FileUp, MessageCircle } from "lucide-react";

import Navbar from "../components/layout/Navbar";
import Footer from "../components/layout/Footer";
import QuoteRequestForm from "../components/quote/QuoteRequestForm";

import "../styles/quote.css";

const KNOWN_SERVICES = ["3d-model-printing", "3d-printed-products", "engineering-prototyping"];

const STEPS = [
  { icon: FileUp, title: "Send your idea", text: "Describe what you need and attach a 3D file, drawing or photo." },
  { icon: Clock3, title: "We review it", text: "We check the design, material and print time." },
  { icon: MessageCircle, title: "Get your price", text: "The quotation appears in My Requests and we email you." },
];

export default function QuotePage() {
  const [searchParams] = useSearchParams();
  const requested = searchParams.get("service");
  const service = KNOWN_SERVICES.includes(requested) ? requested : undefined;

  useEffect(() => {
    document.title = "Request a Quote | JP Smart Tech Labs";
  }, []);

  return (
    <>
      <Navbar />

      <main className="quote-page">
        <section className="quote-page-intro">
          <span className="quote-page-eyebrow">Custom 3D printing</span>
          <h1>
            Request a <span>quote</span>
          </h1>
          <p>
            Tell us about your part, product or prototype. Already have a 3D model?{" "}
            <Link to="/customize">Try the instant price estimator</Link>.
          </p>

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
        </section>

        <section className="quote-page-form">
          <QuoteRequestForm defaults={service ? { service } : {}} />
        </section>
      </main>

      <Footer />
    </>
  );
}
