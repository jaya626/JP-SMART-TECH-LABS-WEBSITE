import { Link } from "react-router-dom";
import Navbar from "../components/layout/Navbar";
import Footer from "../components/layout/Footer";
import PageScene from "../components/common/PageScene";
import { PRINT_MATERIALS } from "../data/printMaterials";
import { CONTACT_WHATSAPP } from "../data/contact";

import "../styles/sections.css";
import "../styles/pages.css";

const RATING_LABELS = [
  ["tensile", "Tensile strength"],
  ["flex", "Flex / elasticity"],
  ["heat", "Heat resistance"],
  ["impact", "Impact resistance"],
];

// Choosing by where the part will be used.
const GUIDE = [
  { title: "Desk, shelf or display", pick: "PLA", why: "Best detail, lowest cost, wide colours" },
  { title: "Outdoors or functional load", pick: "PETG", why: "UV resistant, durable, waterproof" },
  { title: "Near heat, motors or cars", pick: "ABS", why: "Heat-tolerant up to 95°C, sandable" },
  { title: "Needs to bend, grip or cushion", pick: "TPU", why: "Rubber-like flexibility, absorbs impact" },
];

const rupees = (value) => `₹${Number(value).toFixed(1)}`;

function Bars({ value }) {
  return (
    <span className="mat-bars" aria-hidden="true">
      {Array.from({ length: 7 }, (_, i) => (
        <i key={i} className={i < value ? "on" : ""} />
      ))}
    </span>
  );
}

function MaterialsPage() {
  return (
    <>
      <Navbar />

      <main className="info-page">
        <section className="page-band jp-scene-band" aria-labelledby="materials-title">
          <PageScene name="materials" />
          <div className="home-container">
            <nav className="page-breadcrumb" aria-label="Breadcrumb">
              <Link to="/">Home</Link> <span aria-hidden="true">/</span> <span>Materials</span>
            </nav>
            <h1 id="materials-title">3D printing materials guide</h1>
            <p className="info-lead">
              The right plastic depends on where your part will live. Compare properties,
              best uses and pricing for our {PRINT_MATERIALS.length} workshop materials.
            </p>
            <ul className="page-facts">
              <li>Charged by gram weight</li>
              <li>Layers down to 0.12 mm</li>
              <li>Instant estimates in the customizer</li>
            </ul>
          </div>
        </section>

        <section className="info-section" aria-labelledby="compare-title">
          <div className="home-container">
            <h2 id="compare-title" className="page-kicker-title">Compare materials</h2>
            <p className="mat-intro">Compare physical properties, print parameters and custom printing rates.</p>

            <div className="mat-grid">
              {PRINT_MATERIALS.map((material) => (
                <article className="mat-card" key={material.name}>
                  <header>
                    <h3>
                      {material.name} <small>({material.fullName})</small>
                    </h3>
                    <span className="svc-tag">{material.badge}</span>
                  </header>
                  <p className="mat-price">From {rupees(material.rate)} / gram</p>

                  <dl className="mat-text">
                    <dt>Best for</dt>
                    <dd>{material.bestFor}</dd>
                    <dt>Key strengths</dt>
                    <dd>{material.strengths}</dd>
                  </dl>

                  <dl className="mat-ratings">
                    {RATING_LABELS.map(([key, label]) => (
                      <div key={key}>
                        <dt>{label}</dt>
                        <dd>
                          <Bars value={material.ratings[key][0]} />
                          <span>{material.ratings[key][1]}</span>
                        </dd>
                      </div>
                    ))}
                  </dl>

                  <p className="mat-temps">{material.temps}</p>

                  <Link to="/customize" className="jp-btn jp-btn-primary mat-cta">
                    Price with {material.name} <span aria-hidden="true">→</span>
                  </Link>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="info-section info-section-tight" aria-labelledby="guide-title">
          <div className="home-container">
            <h2 id="guide-title" className="page-kicker-title">Where will your part be used?</h2>
            <p className="mat-intro">Pick your use case to find the recommended material.</p>
            <ul className="guide-grid">
              {GUIDE.map((item) => (
                <li key={item.title}>
                  <strong>{item.title}</strong>
                  <span>Use {item.pick}</span>
                  <small>{item.why}</small>
                </li>
              ))}
            </ul>

            <div className="cta-card guide-cta">
              <div>
                <h2>Not sure which material to choose for your project?</h2>
                <p>
                  Tell us about your application, operating temperature and mechanical stress.
                  We will recommend the material, infill and settings.
                </p>
              </div>
              <div className="cta-card-actions">
                <Link to="/customize" className="jp-btn jp-btn-primary">Upload STL for advice <span aria-hidden="true">→</span></Link>
                <a href={CONTACT_WHATSAPP} className="jp-btn jp-btn-secondary" target="_blank" rel="noopener noreferrer">
                  WhatsApp technical support
                </a>
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </>
  );
}

export default MaterialsPage;
