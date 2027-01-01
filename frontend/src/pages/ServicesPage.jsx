import { Link } from "react-router-dom";
import { Box, Check, Cog, Gift, Package, Settings2 } from "lucide-react";
import Navbar from "../components/layout/Navbar";
import Footer from "../components/layout/Footer";
import PageScene from "../components/common/PageScene";
import HowItWorks from "../components/home/HowItWorks";
import { useGstInvoices } from "../queries/catalog";
import { CONTACT_WHATSAPP, WHATSAPP_NUMBER } from "../data/contact";
import { PRINT_MATERIALS } from "../data/printMaterials";

import "../styles/sections.css";
import "../styles/pages.css";

// The five services, as cards with what is included and where to go next.
// `detail` names the service page under /services/ where there is one.
const SERVICES = [
  {
    icon: Box,
    title: "3D model printing",
    subtitle: "CAD and STL to physical parts",
    tag: "Most popular",
    text: "Send us an STL, OBJ, 3MF or STEP file and we turn your digital model into an accurate physical part. Suitable for functional parts, enclosures, architectural models and custom designs.",
    points: ["Layer resolution down to 0.12 mm", "Materials: PLA, PETG, ABS, TPU, Nylon, Resin", "Instant pricing in our 3D customizer"],
    primary: { label: "Price your model", to: "/customize" },
    secondary: { label: "Request custom quote", to: "/quote" },
    detail: "3d-model-printing",
  },
  {
    icon: Cog,
    title: "Engineering prototyping",
    subtitle: "R&D, fit and function testing",
    tag: "For engineers and designers",
    text: "Test form, fit and assembly before tooling or mass production. We iterate with you, helping you verify mechanisms, snap-fits and tolerances with structural materials.",
    points: ["Functional mechanical parts and gear assemblies", "High-strength infill for structural parts", "Fast design revisions"],
    primary: { label: "Discuss prototype", to: "/quote" },
    secondary: { label: "View materials", to: "/materials" },
    detail: "engineering-prototyping",
  },
  {
    icon: Package,
    title: "Bulk and business orders",
    subtitle: "Batch manufacturing",
    tag: "20+ pieces · bulk pricing",
    text: "Need 20, 100 or 1,000 pieces of a custom component, corporate gift or enclosure? Volume discounts, scheduled print runs and a bill with every order.",
    points: ["Tiered bulk pricing per piece", "Custom colours, branding and finishing", "Delivery timeline agreed with your quote"],
    primary: { label: "Get bulk quotation", to: "/bulk-order" },
  },
  {
    icon: Gift,
    title: "3D printed products",
    subtitle: "Ready-made and made to order",
    tag: "Shop",
    text: "Our own catalogue of ready-to-order functional goods: desk organisers, lithophane lamps, custom keychains, home decor and educational items.",
    points: ["Personalised engraving and colour options", "Zero minimum order quantity", "Tested, durable designs for everyday use"],
    primary: { label: "Browse product shop", to: "/shop" },
    detail: "3d-printed-products",
  },
  {
    icon: Settings2,
    title: "Materials consulting and design checks",
    subtitle: "Choose the right polymer",
    tag: "Technical support",
    text: "Not sure which material fits your use? We help you choose between PLA, PETG, ABS, TPU, Nylon or Resin based on strength, heat resistance, UV exposure and flexibility.",
    points: ["Design for additive manufacturing (DfAM) advice", "Strength and infill optimisation", "Application-specific material advice"],
    primary: { label: "Consult our team", to: "/contact" },
    secondary: { label: "Compare materials", to: "/materials" },
    detail: "materials",
  },
];

function ServicesPage() {
  const gstInvoices = useGstInvoices();

  return (
    <>
      <Navbar />

      <main className="info-page">
        <section className="page-band jp-scene-band" aria-labelledby="services-title">
          <PageScene name="services" />
          <div className="home-container">
            <nav className="page-breadcrumb" aria-label="Breadcrumb">
              <Link to="/">Home</Link> <span aria-hidden="true">/</span> <span>Our services</span>
            </nav>
            <h1 id="services-title">Our 3D printing and prototyping services</h1>
            <p className="info-lead">
              From a single replacement part to batches of thousands. We design, print and
              post-process high-precision components in our Coimbatore workshop.
            </p>
            <ul className="page-facts">
              <li>FDM and resin printing</li>
              <li>Layers down to 0.12 mm</li>
              <li>{PRINT_MATERIALS.length} technical materials</li>
              <li>{gstInvoices ? "GST tax invoices" : "Bill with every order"}</li>
            </ul>
          </div>
        </section>

        <section className="info-section" aria-labelledby="core-services-title">
          <div className="home-container">
            <h2 id="core-services-title" className="page-kicker-title">Our five core services</h2>

            <div className="svc-grid">
              {SERVICES.map(({ icon: Icon, ...service }) => (
                <article className="svc-card" key={service.title}>
                  <header>
                    <span className="svc-icon" aria-hidden="true"><Icon size={26} strokeWidth={1.6} /></span>
                    <div>
                      <h3>{service.title}</h3>
                      <p className="svc-subtitle">{service.subtitle}</p>
                    </div>
                    <span className="svc-tag">{service.tag}</span>
                  </header>
                  <p>{service.text}</p>
                  <ul>
                    {service.points.map((point) => (
                      <li key={point}><Check size={16} aria-hidden="true" /> {point}</li>
                    ))}
                  </ul>
                  <div className="svc-actions">
                    <Link to={service.primary.to} className="jp-btn jp-btn-primary">
                      {service.primary.label} <span aria-hidden="true">→</span>
                    </Link>
                    {service.secondary && (
                      <Link to={service.secondary.to} className="jp-btn jp-btn-secondary">
                        {service.secondary.label}
                      </Link>
                    )}
                    {service.detail && (
                      <Link to={`/services/${service.detail}`} className="svc-detail-link">
                        Service details
                      </Link>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <HowItWorks />

        <section className="info-section" aria-labelledby="estimate-title">
          <div className="home-container">
            <div className="cta-card">
              <div>
                <h2 id="estimate-title">Need a custom estimate or special requirements?</h2>
                <p>Send us a drawing, sketch or broken physical part. We will help reverse-engineer and print it.</p>
                <a className="cta-whatsapp-line" href={CONTACT_WHATSAPP} target="_blank" rel="noopener noreferrer">
                  WhatsApp {WHATSAPP_NUMBER} (fastest response)
                </a>
              </div>
              <div className="cta-card-actions">
                <Link to="/quote" className="jp-btn jp-btn-primary">Request a quote <span aria-hidden="true">→</span></Link>
                <a href={CONTACT_WHATSAPP} className="jp-btn jp-btn-secondary" target="_blank" rel="noopener noreferrer">WhatsApp chat</a>
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </>
  );
}

export default ServicesPage;
