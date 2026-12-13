import { Link } from "react-router-dom";
import "../../styles/sections.css";

// The custom print journey, in the order it happens.
const STEPS = [
  {
    title: "Upload your model",
    text: "STL files open straight in the 3D viewer. OBJ, 3MF, STEP or a sketch also work through a quote request.",
  },
  {
    title: "Choose how it is printed",
    text: "Pick material, colour, infill and layer height. The estimate updates as you change them.",
  },
  {
    title: "We check and confirm",
    text: "We look over the file for printability and confirm the final price with you before printing.",
  },
  {
    title: "Printed and delivered",
    text: "Your part is printed, cleaned up and shipped, with tracking in My Orders.",
  },
];

function HowItWorks() {
  return (
    <section className="home-steps" aria-labelledby="home-steps-title">
      <div className="home-container">
        <div className="home-section-head">
          <h2 id="home-steps-title">How a custom print works</h2>
          <Link to="/customize" className="home-text-link">Start with your file</Link>
        </div>

        <ol className="home-steps-list">
          {STEPS.map((step) => (
            <li key={step.title}>
              <h3>{step.title}</h3>
              <p>{step.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

export default HowItWorks;
