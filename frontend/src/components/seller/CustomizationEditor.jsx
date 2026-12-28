import { Plus, Trash2 } from "lucide-react";

import {
  FIELD_TYPES,
  MAX_CUSTOM_FIELDS,
  MAX_TEXT_LENGTH,
  newCustomField,
} from "../../utils/customization";
import "../../styles/customization-fields.css";

// Product form: switch customisation on and list what the customer must
// provide. Turning it off keeps the list, so it can be switched on again.
export default function CustomizationEditor({ enabled, fields, onChange }) {
  const update = (id, changes) =>
    onChange({
      enabled,
      fields: fields.map((field) => (field.id === id ? { ...field, ...changes } : field)),
    });

  const toggle = (event) =>
    onChange({
      enabled: event.target.checked,
      fields: event.target.checked && fields.length === 0 ? [newCustomField()] : fields,
    });

  return (
    <div className="customization-editor">
      <label className="customization-switch">
        <input type="checkbox" role="switch" checked={enabled} onChange={toggle} />
        <span aria-hidden="true" />
        Customers personalise this product
      </label>

      {enabled && (
        <>
          <small className="field-hint">
            Customers must fill in everything below before they can add the product to their cart.
            You will find their answers and files in the order.
          </small>

          {fields.map((field, index) => (
            <div className="customization-editor-row" key={field.id}>
              <div className="product-form-group">
                <label htmlFor={`${field.id}-type`}>Input type</label>
                <select
                  id={`${field.id}-type`}
                  value={field.type}
                  onChange={(event) => update(field.id, { type: event.target.value })}
                >
                  {Object.entries(FIELD_TYPES).map(([type, { label }]) => (
                    <option
                      key={type}
                      value={type}
                      disabled={
                        type === "video" &&
                        fields.some((other) => other.id !== field.id && other.type === "video")
                      }
                    >
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="product-form-group">
                <label htmlFor={`${field.id}-label`}>What to ask for *</label>
                <input
                  id={`${field.id}-label`}
                  value={field.label}
                  maxLength={80}
                  placeholder={field.type === "text" ? "Example: Name on the frame" : "Example: Photo for the frame"}
                  onChange={(event) => update(field.id, { label: event.target.value })}
                />
              </div>

              <button
                type="button"
                className="customization-remove"
                onClick={() => onChange({ enabled, fields: fields.filter((item) => item.id !== field.id) })}
                disabled={fields.length === 1}
                aria-label={`Remove input ${index + 1}`}
                title="Remove input"
              >
                <Trash2 size={15} />
              </button>

              {field.type === "text" && (
                <div className="product-form-group customization-limit">
                  <label htmlFor={`${field.id}-max`}>Character limit</label>
                  <input
                    id={`${field.id}-max`}
                    type="number"
                    min="1"
                    max={MAX_TEXT_LENGTH}
                    step="1"
                    value={field.maxLength ?? 100}
                    onChange={(event) => update(field.id, { maxLength: event.target.value })}
                  />
                </div>
              )}

              <div className={`product-form-group customization-help ${field.type === "text" ? "beside-limit" : ""}`}>
                <label htmlFor={`${field.id}-help`}>Instructions (optional)</label>
                <input
                  id={`${field.id}-help`}
                  value={field.help || ""}
                  maxLength={200}
                  placeholder="Example: Use a clear, bright photo"
                  onChange={(event) => update(field.id, { help: event.target.value })}
                />
              </div>
            </div>
          ))}

          <button
            type="button"
            className="add-specification-btn"
            onClick={() => onChange({ enabled, fields: [...fields, newCustomField("text")] })}
            disabled={fields.length >= MAX_CUSTOM_FIELDS}
          >
            <Plus size={15} />
            Add Input
          </button>
        </>
      )}
    </div>
  );
}
