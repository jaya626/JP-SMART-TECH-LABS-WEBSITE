import { Link } from "react-router-dom";
import Navbar from "../components/layout/Navbar";
import Footer from "../components/layout/Footer";
import ContactClose from "../components/home/ContactClose";

import "../styles/sections.css";
import "../styles/pages.css";

// Who we make things for, in their words.
const PEOPLE = [
  {
    who: "Students and makers",
    need: "Final-year projects, robotics parts and one-off ideas, printed quickly and priced before you commit.",
    path: "/customize",
    action: "Price a print",
  },
  {
    who: "Engineers and product teams",
    need: "Prototypes to check fit, assembly and appearance before tooling, revised as the design moves on.",
    path: "/services/engineering-prototyping",
    action: "Prototyping",
  },
  {
    who: "Businesses",
    need: "Batches of 20 or more, enclosures, fixtures and branded items, with business pricing.",
    path: "/bulk-order",
    action: "Bulk orders",
  },
  {
    who: "Everyone else",
    need: "Replacement parts, gifts and useful things for the desk and home, ready-made in the shop.",
    path: "/shop",
    action: "Visit the shop",
  },
];

function AboutPage() {
  return (
    <>
      <Navbar />

      <main className="info-page">
        <section className="info-hero" aria-labelledby="about-title">
          <div className="home-container info-hero-inner">
            <div>
              <h1 id="about-title">About us</h1>
              <p className="info-lead">
                JP Smart Tech Labs is a 3D printing and prototyping workshop in
                Coimbatore, Tamil Nadu. We turn digital designs into real parts and
                design products of our own.
              </p>
            </div>

            <dl className="info-facts">
              <div>
                <dt>Based in</dt>
                <dd>Coimbatore, Tamil Nadu</dd>
              </div>
              <div>
                <dt>We do</dt>
                <dd>3D printing, products, automation</dd>
              </div>
              <div>
                <dt>Orders</dt>
                <dd>Single parts to bulk batches</dd>
              </div>
            </dl>
          </div>
        </section>

        <section className="info-section" aria-labelledby="about-story-title">
          <div className="home-container info-prose">
            <h2 id="about-story-title">Every product starts as an idea</h2>

            <div className="info-prose-body">
              <p>
                We believe every useful product begins with an idea. Our job is to
                close the gap between a design on a screen and a part you can hold,
                using 3D printing and careful engineering.
              </p>
              <p>
                Our work covers custom 3D printed components, functional prototypes,
                our own range of printed products, and application-focused
                manufacturing. In each case we weigh the same things: how the part
                will be used, how precise it must be, and what it should cost.
              </p>
              <p>
                We keep learning new materials and techniques, because they widen what
                can be made, and we want custom engineering to be within reach of
                students and small businesses, not only large companies.
              </p>
            </div>
          </div>
        </section>

        <section className="info-section info-section-soft" aria-labelledby="about-people-title">
          <div className="home-container">
            <div className="home-section-head">
              <h2 id="about-people-title">Who we make things for</h2>
            </div>

            <ul className="info-rows">
              {PEOPLE.map((person) => (
                <li className="info-row" key={person.who}>
                  <h3>{person.who}</h3>
                  <p>{person.need}</p>
                  <div className="info-row-meta">
                    <Link to={person.path} className="info-link">{person.action}</Link>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <ContactClose />
      </main>

      <Footer />
    </>
  );
}

export default AboutPage;
