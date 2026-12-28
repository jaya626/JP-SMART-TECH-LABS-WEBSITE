import { useEffect, useMemo } from "react";

import { FIELD_TYPES, fileProblem } from "../../utils/customization";
import "../../styles/customization-fields.css";

function FilePreview({ file, type }) {
  const url = useMemo(() => URL.createObjectURL(file), [file]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);

  return type === "image" ? (
    <img src={url} alt="Your photo" />
  ) : (
    <video src={url} muted playsInline controls preload="metadata" />
  );
}

// The details a customer must give for a personalised product.
// values: { fieldId: text or File }, errors: { fieldId: message }.
export default function PersonalizeForm({ fields, values, errors, disabled, onChange, onError }) {
  const chooseFile = (field, event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    const problem = fileProblem(file, field.type);
    if (problem) onError(field.id, problem);
    else onChange(field.id, file);
  };

  return (
    <fieldset className="personalize-form" disabled={disabled}>
      <legend>Personalise your product</legend>
      <p className="personalize-intro">We need these details to make it. All are required.</p>

      {fields.map((field) => {
        const inputId = `personalize-${field.id}`;
        const noteId = `${inputId}-note`;
        const errorId = `${inputId}-error`;
        const value = values[field.id];
        const error = errors[field.id];
        const inputProps = {
          id: inputId,
          "aria-required": true,
          "aria-invalid": Boolean(error),
          "aria-describedby": error ? `${noteId} ${errorId}` : noteId,
        };

        return (
          <div className={`personalize-field ${error ? "has-error" : ""}`} key={field.id}>
            <label htmlFor={inputId}>
              {field.label} <span aria-hidden="true">*</span>
            </label>

            {field.type === "text" ? (
              <>
                <textarea
                  {...inputProps}
                  rows={field.maxLength > 60 ? 3 : 1}
                  maxLength={field.maxLength}
                  value={value || ""}
                  onChange={(event) => onChange(field.id, event.target.value)}
                />
                <small id={noteId}>
                  {field.help && `${field.help} · `}
                  {(value || "").length}/{field.maxLength} characters
                </small>
              </>
            ) : (
              <>
                <div className="personalize-file">
                  {value && <FilePreview file={value} type={field.type} />}
                  <div>
                    {value && <strong>{value.name}</strong>}
                    <input
                      {...inputProps}
                      type="file"
                      className="sr-only"
                      accept={FIELD_TYPES[field.type].extensions.join(",")}
                      onChange={(event) => chooseFile(field, event)}
                    />
                    <label htmlFor={inputId} className="personalize-upload">
                      {value ? "Change" : "Upload"} {FIELD_TYPES[field.type].label.toLowerCase()}
                    </label>
                  </div>
                </div>
                <small id={noteId}>
                  {field.help && `${field.help} · `}
                  {FIELD_TYPES[field.type].rules}
                </small>
              </>
            )}

            {error && (
              <p className="personalize-error" id={errorId} role="alert">
                {error}
              </p>
            )}
          </div>
        );
      })}
    </fieldset>
  );
}
