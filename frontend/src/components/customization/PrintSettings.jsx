// Print options for the customise page: the choices, their defaults and
// the panel that edits one file (or every file at once).

export const COLORS = [
  { name: "white", label: "White", hex: "#F4F4F2" },
  { name: "black", label: "Black", hex: "#1C1C1E" },
  { name: "grey", label: "Grey", hex: "#8A8F98" },
  { name: "red", label: "Red", hex: "#E53935" },
  { name: "orange", label: "Orange", hex: "#FF6A1F" },
  { name: "yellow", label: "Yellow", hex: "#F5C518" },
  { name: "green", label: "Green", hex: "#2E9E57" },
  { name: "blue", label: "Blue", hex: "#2563EB" },
];

export const colorHex = (name) => COLORS.find((color) => color.name === name)?.hex || COLORS[0].hex;

export const INFILLS = [10, 15, 20, 40, 60, 100];

// Layer heights each nozzle can print.
export const LAYERS_BY_NOZZLE = {
  0.4: [
    { value: 0.12, label: "Fine" },
    { value: 0.16, label: "Smooth" },
    { value: 0.2, label: "Standard" },
    { value: 0.28, label: "Draft" },
  ],
  0.2: [
    { value: 0.08, label: "Ultra fine" },
    { value: 0.12, label: "Fine" },
  ],
};

export const NOZZLES = [
  { value: 0.4, label: "Standard detail" },
  { value: 0.2, label: "Fine detail" },
];

export const DEFAULT_SETTINGS = {
  material: "PLA",
  color: "white",
  infill: 15,
  layer: 0.2,
  nozzle: 0.4,
  quantity: 1,
};

// Keeps the layer height valid when the nozzle changes.
export const fixSettings = (settings) => {
  const layers = LAYERS_BY_NOZZLE[settings.nozzle] || LAYERS_BY_NOZZLE[0.4];
  if (layers.some((layer) => layer.value === settings.layer)) return settings;
  const nearest = layers.reduce((best, layer) =>
    Math.abs(layer.value - settings.layer) < Math.abs(best.value - settings.layer) ? layer : best);
  return { ...settings, layer: nearest.value };
};

function ChoiceRow({ label, children }) {
  return (
    <fieldset className="studio-field">
      <legend>{label}</legend>
      <div className="studio-choices">{children}</div>
    </fieldset>
  );
}

function Choice({ active, onClick, children, title, mixed = false }) {
  return (
    <button
      type="button"
      className={`studio-choice${active ? " active" : ""}${mixed ? " mixed" : ""}`}
      aria-pressed={active}
      onClick={onClick}
      title={title}
    >
      {children}
    </button>
  );
}

/**
 * values:    the settings shown (for "all files", the first file's)
 * mixedKeys: settings that differ between files (shown as mixed)
 * onChange:  (key, value) => void
 */
export function PrintOptionsPanel({ values, mixedKeys = [], materials, onChange, disabled = false }) {
  const isMixed = (key) => mixedKeys.includes(key);
  const layers = LAYERS_BY_NOZZLE[values.nozzle] || LAYERS_BY_NOZZLE[0.4];

  return (
    <div className={`studio-options${disabled ? " is-disabled" : ""}`} aria-disabled={disabled}>
      <ChoiceRow label="Material">
        {materials.map((material) => (
          <Choice
            key={material.name}
            active={!isMixed("material") && values.material === material.name}
            onClick={() => onChange("material", material.name)}
          >
            <strong>{material.name}</strong>
            <span>₹{(material.ratePaisePerGram / 100).toFixed(2)}/g</span>
          </Choice>
        ))}
      </ChoiceRow>

      <fieldset className="studio-field">
        <legend>Colour{isMixed("color") ? " (mixed)" : ""}</legend>
        <div className="studio-swatches">
          {COLORS.map((color) => (
            <button
              type="button"
              key={color.name}
              className={`studio-swatch${!isMixed("color") && values.color === color.name ? " active" : ""}`}
              style={{ "--swatch": color.hex }}
              onClick={() => onChange("color", color.name)}
              aria-label={color.label}
              aria-pressed={!isMixed("color") && values.color === color.name}
              title={color.label}
            />
          ))}
        </div>
      </fieldset>

      <ChoiceRow label="Nozzle">
        {NOZZLES.map((nozzle) => (
          <Choice
            key={nozzle.value}
            active={!isMixed("nozzle") && values.nozzle === nozzle.value}
            onClick={() => onChange("nozzle", nozzle.value)}
          >
            <strong>{nozzle.value.toFixed(1)} mm</strong>
            <span>{nozzle.label}</span>
          </Choice>
        ))}
      </ChoiceRow>

      <ChoiceRow label="Layer height">
        {layers.map((layer) => (
          <Choice
            key={layer.value}
            active={!isMixed("layer") && values.layer === layer.value}
            onClick={() => onChange("layer", layer.value)}
          >
            <strong>{layer.value.toFixed(2)} mm</strong>
            <span>{layer.label}</span>
          </Choice>
        ))}
      </ChoiceRow>

      <ChoiceRow label="Infill">
        {INFILLS.map((value) => (
          <Choice
            key={value}
            active={!isMixed("infill") && values.infill === value}
            onClick={() => onChange("infill", value)}
          >
            <strong>{value}%</strong>
          </Choice>
        ))}
      </ChoiceRow>

      <div className="studio-field studio-quantity">
        <span className="studio-legend" id="studio-quantity-label">
          Quantity{isMixed("quantity") ? " (mixed)" : ""}
        </span>
        <div className="studio-stepper" role="group" aria-labelledby="studio-quantity-label">
          <button
            type="button"
            onClick={() => onChange("quantity", Math.max(1, values.quantity - 1))}
            disabled={values.quantity <= 1}
            aria-label="Fewer"
          >
            −
          </button>
          <input
            type="number"
            min={1}
            max={1000}
            value={values.quantity}
            aria-label="Quantity"
            onChange={(event) => {
              const next = Math.round(Number(event.target.value));
              if (Number.isFinite(next)) onChange("quantity", Math.min(1000, Math.max(1, next)));
            }}
          />
          <button
            type="button"
            onClick={() => onChange("quantity", Math.min(1000, values.quantity + 1))}
            disabled={values.quantity >= 1000}
            aria-label="More"
          >
            +
          </button>
        </div>
      </div>
    </div>
  );
}
