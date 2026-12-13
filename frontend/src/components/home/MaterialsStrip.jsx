import { Link } from "react-router-dom";
import { PRINT_MATERIALS } from "../../data/printMaterials";
import "../../styles/sections.css";

const rupees = (value) => `₹${Number.isInteger(value) ? value : value.toFixed(1)}`;

// Materials as filament swatches with their price per gram.
function MaterialsStrip() {
  return (
    <section className="home-materials" aria-labelledby="home-materials-title">
      <div className="home-container">
        <div className="home-section-head">
          <div>
            <h2 id="home-materials-title">Materials and prices</h2>
            <p>Charged by the weight of your finished part. Infill and layer height change the weight.</p>
          </div>
          <Link to="/materials" className="home-text-link">Compare materials</Link>
        </div>

        <ul className="home-materials-list">
          {PRINT_MATERIALS.map((material) => (
            <li key={material.name}>
              <span
                className="home-swatch"
                style={{ "--swatch": material.colour }}
                aria-hidden="true"
              />
              <span className="home-material-name">{material.name}</span>
              <span className="home-material-use">{material.use}</span>
              <span className="home-material-price">
                <strong>{rupees(material.rate)}</strong> per gram
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export default MaterialsStrip;
