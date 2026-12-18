import { Link } from "react-router-dom";
import { Layers, MapPin, Ruler, Scissors, BadgeIndianRupee, Box, HeartHandshake, MoveVertical } from "lucide-react";
import Printer3D from "./Printer3D";
import { PRINT_MATERIALS } from "../../data/printMaterials";
import "./Hero.css";

const HIGHLIGHTS = [
  { icon: Scissors, label: "100% custom fit" },
  { icon: BadgeIndianRupee, label: "Zero minimum order" },
  { icon: Layers, label: `${PRINT_MATERIALS.length} tested materials` },
  { icon: HeartHandshake, label: "Supports local makers" },
];

const FEATURES = [
  { icon: MapPin, title: "From our Coimbatore workshop", text: "Printed directly by our own team" },
  { icon: MoveVertical, title: "0.12 mm ultra detail", text: "High-precision layer resolution" },
  { icon: Box, title: "Tested materials", text: PRINT_MATERIALS.map((m) => m.name).join(", ") },
  { icon: Ruler, title: "Live 3D preview", text: "See and price your model before you order" },
];

// Home page hero: headline, highlights and the two ways to start, beside
// a live 3D printer working on a part, lit like a studio product shot.
function Hero() {
  return (
    <>
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-container">
          <div className="hero-content">
            <h1 className="hero-title" id="hero-title">
              Precision by Tech.
              <span className="hero-title-accent">Made by Us.</span>
            </h1>

            <p className="hero-description">
              Custom 3D printing and smart products, directly from our Coimbatore
              workshop to your doorstep.
            </p>

            <ul className="hero-highlights">
              {HIGHLIGHTS.map(({ icon: Icon, label }) => (
                <li key={label}>
                  <Icon size={24} strokeWidth={1.6} aria-hidden="true" />
                  <span>{label}</span>
                </li>
              ))}
            </ul>

            <div className="hero-buttons">
              <Link to="/customize" className="hero-primary-btn">
                Upload STL / price print <span aria-hidden="true">→</span>
              </Link>
              <Link to="/about" className="hero-secondary-btn">
                About our workshop
              </Link>
            </div>
          </div>

          <div className="hero-visual">
            <Printer3D />
            <span className="hero-note" aria-hidden="true">Crafted from digital to real</span>
          </div>
        </div>
      </section>

      <section className="hero-features" aria-label="Why print with us">
        <ul className="hero-features-list">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <li key={title}>
              <Icon size={26} strokeWidth={1.6} aria-hidden="true" />
              <span>
                <strong>{title}</strong>
                <small>{text}</small>
              </span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

export default Hero;
