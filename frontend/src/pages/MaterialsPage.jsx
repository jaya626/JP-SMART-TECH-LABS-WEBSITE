import Navbar from "../components/layout/Navbar";
import Footer from "../components/layout/Footer";
import {
  Layers3,
  Printer,
  ShieldCheck,
  CheckCircle2,
  ArrowUpRight,
  Ruler,
  Settings2,
  Box,
  Droplets,
  Zap,
} from "lucide-react";

import "../styles/materials.css";

const materials = [
  {
    number: "01",
    code: "PLA",
    fullName: "Polylactic Acid",
    tagline: "Easy Printing. Excellent Detail.",
    description:
      "PLA is a user-friendly 3D printing material known for good dimensional accuracy and excellent detail reproduction.",
    features: [
      "Easy to print with good dimensional accuracy.",
      "Ideal for concept models, decorative products, and prototypes.",
    ],
    applications: ["Concept Models", "Decorative Products", "Prototypes"],
    icon: Layers3,
    className: "material-pla",
  },
  {
    number: "02",
    code: "PETG",
    fullName: "Polyethylene Terephthalate Glycol",
    tagline: "Strength. Durability. Versatility.",
    description:
      "PETG offers a practical combination of strength, impact resistance, and layer adhesion for functional printing requirements.",
    features: [
      "Good impact resistance and layer adhesion.",
      "Suitable for functional parts, enclosures, and utility products.",
    ],
    applications: ["Functional Parts", "Enclosures", "Utility Products"],
    icon: ShieldCheck,
    className: "material-petg",
  },
  {
    number: "03",
    code: "TPU",
    fullName: "Thermoplastic Polyurethane",
    tagline: "Flexibility. Elasticity. Performance.",
    description:
      "TPU is a flexible material designed for applications requiring elasticity, flexibility, and abrasion resistance.",
    features: [
      "Flexible, elastic, and abrasion-resistant.",
      "Ideal for protective covers, flexible grips, and cushioning components.",
    ],
    applications: ["Protective Covers", "Flexible Grips", "Cushioning"],
    icon: Zap,
    className: "material-tpu",
  },
  {
    number: "04",
    code: "PVA",
    fullName: "Polyvinyl Alcohol",
    tagline: "Water-Soluble. Complex Support.",
    description:
      "PVA is a water-soluble support material that helps produce complex geometries and intricate 3D printed structures.",
    features: [
      "Water-soluble support material.",
      "Suitable for complex geometries, overhangs, and dual-extrusion printing.",
    ],
    applications: ["Complex Geometries", "Overhangs", "Dual-Extrusion"],
    icon: Droplets,
    className: "material-pva",
  },
];

const specifications = [
  {
    icon: Ruler,
    label: "Filament Diameter",
    value: "1.75 mm",
    detail: "Standard filament diameter",
  },
  {
    icon: Layers3,
    label: "Available Materials",
    value: "PLA, PETG, TPU, PVA",
    detail: "Four material options",
  },
  {
    icon: Printer,
    label: "Printing Technology",
    value: "FDM",
    detail: "Fused Deposition Modeling",
  },
  {
    icon: Settings2,
    label: "Applications",
    value: "Prototyping & Custom Manufacturing",
    detail: "Design and production requirements",
  },
];

function MaterialsPage() {
  return (
    <>
      <Navbar />

      <main className="materials-page">

        {/* HERO SECTION */}
        <section className="materials-hero">
          <div className="materials-container materials-hero-layout">

            <div className="materials-hero-content">
              <span className="materials-eyebrow">
                JP SMART TECH LABS / MATERIAL SOLUTIONS
              </span>

              <h1>
                3D PRINTING
                <span>MATERIALS.</span>
              </h1>

              <h2>The Right Material for Every Application.</h2>

              <p>
                At <strong>JP SMART TECH LABS</strong>, we offer a
                selection of 3D printing filaments to support
                different design, prototyping, and manufacturing
                requirements.
              </p>

              <a href="#material-options" className="materials-primary-link">
                EXPLORE MATERIALS
                <ArrowUpRight size={18} />
              </a>

              <div className="materials-hero-points">
                <span>
                  <CheckCircle2 size={16} />
                  Four Material Options
                </span>
                <span>
                  <CheckCircle2 size={16} />
                  FDM Technology
                </span>
              </div>
            </div>

            <div className="materials-hero-visual">
              <div className="materials-orbit orbit-one" />
              <div className="materials-orbit orbit-two" />

              <div className="materials-visual-card">
                <div className="materials-visual-top">
                  <span>JP SMART TECH LABS</span>
                  <span>01 — 04</span>
                </div>

                <div className="materials-visual-icon">
                  <Layers3 size={88} strokeWidth={1.15} />
                </div>

                <div className="materials-visual-bottom">
                  <span>DESIGN</span>
                  <span>PRINT</span>
                  <span>CREATE</span>
                </div>
              </div>

              <div className="materials-floating-tag">
                <Printer size={18} />
                <span>FDM 3D PRINTING</span>
              </div>
            </div>

          </div>
        </section>

        {/* MATERIALS SECTION */}
        <section className="materials-section" id="material-options">
          <div className="materials-container">

            <div className="materials-section-heading">
              <span className="materials-eyebrow">
                EXPLORE OUR MATERIALS
              </span>

              <h2>
                Engineered for
                <span> Different Possibilities.</span>
              </h2>

              <p>
                Every project has different requirements. Choose
                from our range of materials based on your design,
                functionality, and application needs.
              </p>
            </div>

            <div className="materials-grid">
              {materials.map((material) => {
                const Icon = material.icon;

                return (
                  <article
                    className={`materials-card ${material.className}`}
                    key={material.code}
                  >
                    <div className="materials-card-top">
                      <div className="materials-card-title">
                        <span className="materials-number">
                          {material.number}
                        </span>
                        <div className="materials-code">
                          {material.code}
                        </div>
                      </div>

                      <div className="materials-card-icon">
                        <Icon size={28} strokeWidth={1.7} />
                      </div>
                    </div>

                    <h3>{material.fullName}</h3>
                    <h4>{material.tagline}</h4>

                    <p className="materials-description">
                      {material.description}
                    </p>

                    <div className="materials-feature-list">
                      {material.features.map((feature) => (
                        <div className="materials-feature" key={feature}>
                          <CheckCircle2 size={17} />
                          <span>{feature}</span>
                        </div>
                      ))}
                    </div>

                    <div className="materials-card-footer">
                      <span>APPLICATIONS</span>

                      <div className="materials-tags">
                        {material.applications.map((application) => (
                          <span key={application}>{application}</span>
                        ))}
                      </div>
                    </div>

                    <div className="materials-card-accent" />
                  </article>
                );
              })}
            </div>

          </div>
        </section>

        {/* TECHNICAL SPECIFICATIONS */}
        <section className="materials-spec-section">
          <div className="materials-container">

            <div className="materials-spec-heading">
              <span className="materials-eyebrow">
                TECHNICAL INFORMATION
              </span>

              <h2>
                Technical
                <span> Specifications.</span>
              </h2>

              <p>
                Key specifications of the 3D printing materials
                offered by JP SMART TECH LABS.
              </p>
            </div>

            <div className="materials-spec-grid">
              {specifications.map((specification, index) => {
                const Icon = specification.icon;

                return (
                  <article
                    className="materials-spec-card"
                    key={specification.label}
                  >
                    <div className="materials-spec-top">
                      <span>0{index + 1}</span>

                      <div className="materials-spec-icon">
                        <Icon size={23} />
                      </div>
                    </div>

                    <p>{specification.label}</p>
                    <h3>{specification.value}</h3>

                    <span className="materials-spec-detail">
                      {specification.detail}
                    </span>
                  </article>
                );
              })}
            </div>



          </div>
        </section>
        {/* CLOSING CTA SECTION */}
        <section className="materials-closing">
          <div className="materials-container materials-closing-layout">

            <div className="materials-closing-content">
              <span className="materials-eyebrow">
                LET'S BUILD SOMETHING
              </span>

              <h2>
                Have a material requirement?
                <span> Let's discuss it.</span>
              </h2>

              <p>
                Share your design, product concept, or material
                requirements with JP SMART TECH LABS.
              </p>
            </div>

            <a href="/contact" className="materials-closing-link">
              DISCUSS YOUR PROJECT
              <ArrowUpRight size={18} />
            </a>

          </div>
        </section>

      </main>

      <Footer />
    </>
  );
}

export default MaterialsPage;



