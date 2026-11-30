import Navbar from "../components/layout/Navbar";
import Footer from "../components/layout/Footer";
import "../styles/terms-conditions.css";

const policySections = [
  {
    title: "3D Printing Warranty",
    paragraphs: [
      "JP SMART TECH LABS warrants that products manufactured by us will substantially match the specifications and features of the approved 3D model, subject to the normal limitations of 3D printing technology.",
      "Due to the nature of 3D printing, minor variations in appearance, colour, surface finish, dimensions and weight may occur. Such variations are not automatically considered manufacturing defects.",
      "We do not guarantee that a printed model will be suitable for any particular application unless this has been specifically agreed upon in writing."
    ]
  },
  {
    title: "Inspection & Warranty Claims",
    paragraphs: [
      "Customers are requested to inspect their products immediately upon delivery.",
      "If a product arrives damaged or has a manufacturing defect, please contact JP SMART TECH LABS through our official email or customer support channel within 48 hours of receiving the product.",
      "Please provide your order details, photographs and a description of the issue to help us assess the claim.",
      "Do not return the product unless instructed by our team.",
      "After reviewing the claim, JP SMART TECH LABS will determine the appropriate resolution, which may include repair, replacement or refund, depending on the nature of the issue and applicable consumer protection laws.",
      "Where a defect covered by this policy is confirmed, reasonable return transportation costs will be borne by JP SMART TECH LABS."
    ]
  },
  {
    title: "Video & Photo Evidence for Claims",
    paragraphs: [
      "Customers are encouraged to record a continuous unboxing video immediately upon receipt. The video should clearly show the package condition, opening of the package and the product received.",
      "For claims involving damage, missing parts or visible defects, JP SMART TECH LABS may request the unboxing video, photographs and other information reasonably needed to assess the claim.",
      "Claims should be reported within 48 hours of receipt. If unboxing video evidence is unavailable, the claim will still be assessed based on the available evidence and applicable consumer protection laws."
    ]
  },
  {
    title: "Product Usage & Safety",
    paragraphs: [
      "3D-printed products supplied by JP SMART TECH LABS are intended for their specified applications only.",
      "Unless explicitly stated and certified otherwise:"
    ],
    bullets: [
      "Products must not be used as electrical safety components or in direct contact with live electrical systems.",
      "Products are not certified for food contact or food storage.",
      "Products should not be used to store liquids or substances.",
      "Products must be kept away from excessive heat, flames and high-temperature environments.",
      "Products must not be used for safety-critical or load-bearing applications without appropriate testing and approval."
    ],
    ending:
      "Customers are responsible for ensuring that products are suitable for their intended application."
  },
  {
    title: "Important Notice",
    paragraphs: [
      "The performance and durability of 3D-printed products depend on material selection, printing orientation, environmental conditions and usage.",
      "Please contact JP SMART TECH LABS before ordering if you have specific technical, strength, temperature or application requirements."
    ]
  },
  {
    title: "Applicable Consumer Rights",
    paragraphs: [
      "Nothing in this policy is intended to exclude, restrict or override rights or remedies available to consumers under applicable Indian law. Claims will be reviewed fairly based on the product, evidence available and applicable legal requirements."
    ]
  }
];

function TermsConditionsPage() {
  return (
    <>
      <Navbar />

      <main className="terms-page">
        <section className="terms-hero">
          <div className="terms-hero-inner">
            <div className="terms-hero-left">
              <div className="terms-breadcrumb">
                JP SMART TECH LABS <span>/</span> COMPANY POLICY
              </div>

              <h1>
                TERMS &amp;
                <br />
                <span>CONDITIONS.</span>
              </h1>

              <h2>Clear Policies. Confident Shopping.</h2>

              <p className="terms-hero-description">
                Understand our product warranty, inspection process, returns
                and safety guidelines before placing your order with JP SMART
                TECH LABS.
              </p>

              <a href="#policy-content" className="terms-explore-button">
                EXPLORE OUR POLICY
                <span aria-hidden="true">↗</span>
              </a>

              <div className="terms-hero-features">
                <span><i>✓</i> Product Warranty</span>
                <span><i>✓</i> Safety Guidelines</span>
              </div>
            </div>

            <div className="terms-hero-right" aria-hidden="true">
              <div className="terms-orbit terms-orbit-one" />
              <div className="terms-orbit terms-orbit-two" />

              <div className="terms-visual-card">
                <div className="terms-visual-top">
                  <span>JP SMART TECH LABS</span>
                  <span>01 — 06</span>
                </div>

                <div className="terms-visual-icon">
                  <div className="terms-document-shape">
                    <span />
                    <span />
                    <span />
                  </div>
                  <div className="terms-check-mark">✓</div>
                </div>

                <div className="terms-visual-bottom">
                  <span>PROTECT</span>
                  <span>CREATE</span>
                  <span>DELIVER</span>
                </div>
              </div>

              <div className="terms-floating-label">
                <span className="terms-shield-icon">✓</span>
                <span>OUR COMMITMENT</span>
              </div>
            </div>
          </div>
        </section>

        <section className="terms-content" id="policy-content">
          <div className="terms-document-heading">
            <span className="terms-document-label">COMPANY POLICY</span>
            <h2>Warranty, Returns <span className="terms-heading-orange">&amp; Product Safety Policy</span></h2>
            <p>
              This policy explains how JP SMART TECH LABS handles product
              inspection, warranty claims and product-use limitations for
              3D-printed products.
            </p>
          </div>

          <div className="terms-sections">
            {policySections.map((section, index) => (
              <article className="terms-section-card" key={section.title}>
                <div className="terms-section-number">
                  {String(index + 1).padStart(2, "0")}
                </div>

                <div className="terms-section-body">
                  <h3>{section.title}</h3>

                  {section.paragraphs?.map((paragraph, paragraphIndex) => (
                    <p key={paragraphIndex}>{paragraph}</p>
                  ))}

                  {section.bullets && (
                    <ul>
                      {section.bullets.map((item, itemIndex) => (
                        <li key={itemIndex}>{item}</li>
                      ))}
                    </ul>
                  )}

                  {section.ending && <p>{section.ending}</p>}
                </div>
              </article>
            ))}
          </div>

          <div className="terms-closing-banner">

  <div className="terms-banner-art terms-banner-left">
    <div className="terms-shield">
      <svg viewBox="0 0 100 110" fill="none">
        <path
          d="M50 5 L88 20 V48 C88 73 72 91 50 104 C28 91 12 73 12 48 V20 Z"
          fill="url(#shieldGradient)"
          stroke="#8D50C1"
          strokeWidth="3"
        />
        <path
          d="M30 54 L44 68 L72 38"
          stroke="white"
          strokeWidth="9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <defs>
          <linearGradient id="shieldGradient" x1="10" y1="5" x2="90" y2="105">
            <stop stopColor="#B66CEB" />
            <stop offset="1" stopColor="#542078" />
          </linearGradient>
        </defs>
      </svg>
    </div>
  </div>

  <div className="terms-banner-center">
    <span className="terms-banner-brand">JP SMART TECH LABS</span>

    <h2>
      Terms <span>&amp; Conditions</span>
    </h2>

    <div className="terms-banner-divider">
      <span />
      <div className="terms-handshake">🤝</div>
      <span />
    </div>

    <p className="terms-banner-message">
      Thank you for choosing JP SMART TECH LABS.
    
      We appreciate your trust in our products and services.
    </p>

    <div className="terms-banner-contact">
      <span className="terms-mail-icon">✉</span>
      <a href="mailto:jpsmarttechlabs@gmail.com?subject=Enquiry%20-%20JP%20SMART%20TECH%20LABS">
  jpsmarttechlabs@gmail.com
</a>
    </div>

    <p className="terms-banner-location">
      Coimbatore, Tamil Nadu, India
    </p>
  </div>

  <div className="terms-banner-art terms-banner-right">
    <div className="terms-printer">
      <div className="terms-printer-handle" />
      <div className="terms-printer-frame">
        <div className="terms-printer-top">
          <span />
        </div>
        <div className="terms-printer-nozzle" />
        <div className="terms-printer-object">
          <div />
        </div>
        <div className="terms-printer-bed" />
      </div>
      <div className="terms-filament">
        <span />
      </div>
    </div>
  </div>

</div>
        </section>
      </main>

      <Footer />
    </>
  );
}

export default TermsConditionsPage;



