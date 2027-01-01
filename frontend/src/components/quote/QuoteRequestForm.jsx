import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { CircleCheck, FileUp, Send } from "lucide-react";

import "./QuoteRequestForm.css";

import { getApiErrorMessage, getAuthSession, isSignedIn } from "../../services/api";
import {
  MAX_QUOTE_FILE_BYTES,
  QUOTE_FILE_EXTENSIONS,
  submitQuoteRequest,
} from "../../services/quoteService";
import { isTotalTooLarge, TOTAL_UPLOAD_MESSAGE } from "../../utils/uploadLimits";

const SERVICES = [
  ["3d-model-printing", "3D model printing"],
  ["3d-printed-products", "Custom 3D printed product"],
  ["engineering-prototyping", "Engineering prototype"],
  ["other", "Something else"],
];

const formatSize = (bytes) =>
  bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;

const todayIso = () => new Date().toISOString().slice(0, 10);

/**
 * Sends a custom print request to the seller's Custom Studio.
 *
 * attachedFile: a File already chosen elsewhere.
 * attachedFiles: several Files (the customise page), sent together.
 * getPicture: draws a JPG of the models for the bill (the customise page).
 * defaults: prefilled fields (material, colour, quantity, print settings,
 *   and "parts": JSON with each file's settings and Bambu figures).
 */
export default function QuoteRequestForm({
  attachedFile = null,
  attachedFiles = null,
  allowFileUpload = true,
  getPicture = null,
  defaults = {},
  onSubmitted,
  onCancel,
}) {
  const location = useLocation();
  const session = getAuthSession();
  const role = session?.profile?.role;

  const [fields, setFields] = useState({
    title: defaults.title || "",
    description: defaults.description || "",
    service: defaults.service || "3d-model-printing",
    quantity: defaults.quantity || 1,
    notes: "",
    requiredDate: "",
    budgetRupees: "",
  });
  const [file, setFile] = useState(attachedFile);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState("");
  const [progress, setProgress] = useState(0);
  const [isSending, setIsSending] = useState(false);
  const [sent, setSent] = useState(null);

  const update = (field) => (event) => {
    setFields((current) => ({ ...current, [field]: event.target.value }));
    setErrors((current) => ({ ...current, [field]: "" }));
  };

  const chooseFile = (event) => {
    const chosen = event.target.files?.[0] || null;
    event.target.value = "";
    if (!chosen) return;

    const extension = chosen.name.slice(chosen.name.lastIndexOf(".")).toLowerCase();

    if (!QUOTE_FILE_EXTENSIONS.includes(extension)) {
      setErrors((current) => ({ ...current, file: "Upload an STL, OBJ, 3MF, STEP, ZIP, PDF or image file." }));
      return;
    }

    if (chosen.size > MAX_QUOTE_FILE_BYTES) {
      setErrors((current) => ({ ...current, file: "The file must be 20 MB or smaller." }));
      return;
    }

    setErrors((current) => ({ ...current, file: "" }));
    setFile(chosen);
  };

  const validate = () => {
    const next = {};
    const quantity = Number(fields.quantity);

    if (fields.title.trim().length < 3) next.title = "Give your project a short title (3+ characters).";
    if (fields.description.trim().length < 10) next.description = "Describe what you need (10+ characters).";
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 1000) next.quantity = "Quantity must be 1 to 1000.";
    if (fields.requiredDate && fields.requiredDate < todayIso()) next.requiredDate = "Pick today or a later date.";
    if (fields.budgetRupees !== "" && !(Number(fields.budgetRupees) >= 0)) next.budgetRupees = "Enter a valid amount.";
    if (file && file.size > MAX_QUOTE_FILE_BYTES) next.file = "The file must be 20 MB or smaller.";
    if (attachedFiles?.length && isTotalTooLarge(attachedFiles)) next.file = TOTAL_UPLOAD_MESSAGE;

    return next;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isSending) return;

    setMessage("");
    const nextErrors = validate();
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setIsSending(true);
    setProgress(0);

    try {
      // The request is sent without a picture if it can't be drawn.
      const picture = getPicture ? await getPicture().catch(() => null) : null;
      const request = await submitQuoteRequest(
        {
          title: fields.title.trim(),
          description: fields.description.trim(),
          service: fields.service,
          quantity: fields.quantity,
          notes: fields.notes.trim(),
          requiredDate: fields.requiredDate,
          budgetRupees: fields.budgetRupees,
          material: defaults.material,
          color: defaults.color,
          infill: defaults.infill,
          layerHeight: defaults.layerHeight,
          estimatePaise: defaults.estimatePaise,
          parts: defaults.parts,
        },
        attachedFiles?.length ? attachedFiles : file,
        setProgress,
        picture
      );

      setSent(request);
      onSubmitted?.(request);
    } catch (error) {
      const fieldErrors = {};
      (error?.data?.errors || []).forEach(({ field, message: text }) => {
        if (field && !fieldErrors[field]) fieldErrors[field] = text;
      });
      setErrors(fieldErrors);
      setMessage(Object.keys(fieldErrors).length ? "Please correct the highlighted fields." : getApiErrorMessage(error));
    } finally {
      setIsSending(false);
    }
  };

  // ---------- Not a customer ----------

  if (!isSignedIn(session)) {
    return (
      <div className="quote-form quote-form-gate">
        <h2>Log in to request a quote</h2>
        <p>We'll keep your request and quotation in your account.</p>
        <div className="quote-form-actions">
          <Link to="/login" state={{ from: location }} className="quote-primary">Log in</Link>
          <Link to="/register" state={{ from: location }} className="quote-secondary">Create account</Link>
        </div>
      </div>
    );
  }

  if (role !== "customer") {
    return (
      <div className="quote-form quote-form-gate">
        <h2>Customer account needed</h2>
        <p>Quote requests are sent from a customer account.</p>
        {onCancel && (
          <button type="button" className="quote-secondary" onClick={onCancel}>Close</button>
        )}
      </div>
    );
  }

  // ---------- Sent ----------

  if (sent) {
    return (
      <div className="quote-form quote-form-done" role="status">
        <CircleCheck size={34} />
        <h2>Request sent!</h2>
        <p>
          Your request <strong>{sent.request_number}</strong> is with our team.
          We'll email you a quotation, usually within 1-2 working days.
        </p>
        <div className="quote-form-actions">
          <Link to="/customer-account?section=requests" className="quote-primary">View my requests</Link>
          {onCancel && (
            <button type="button" className="quote-secondary" onClick={onCancel}>Close</button>
          )}
        </div>
      </div>
    );
  }

  const errorText = (field) =>
    errors[field] ? <small className="quote-error" role="alert">{errors[field]}</small> : null;

  return (
    <form className="quote-form" onSubmit={handleSubmit} noValidate>
      <div className="quote-grid">
        <label className="quote-field quote-span-2">
          <span>Project title</span>
          <input
            value={fields.title}
            onChange={update("title")}
            maxLength={200}
            placeholder="e.g. Drone frame, gear replacement"
            aria-invalid={Boolean(errors.title)}
            disabled={isSending}
          />
          {errorText("title")}
        </label>

        <label className="quote-field quote-span-2">
          <span>What do you need?</span>
          <textarea
            value={fields.description}
            onChange={update("description")}
            maxLength={2000}
            rows={4}
            placeholder="Size, use, finish, strength or anything else we should know"
            aria-invalid={Boolean(errors.description)}
            disabled={isSending}
          />
          {errorText("description")}
        </label>

        <label className="quote-field">
          <span>Service</span>
          <select value={fields.service} onChange={update("service")} disabled={isSending}>
            {SERVICES.map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>

        <label className="quote-field">
          <span>Quantity</span>
          <input
            type="number"
            min={1}
            max={1000}
            value={fields.quantity}
            onChange={update("quantity")}
            aria-invalid={Boolean(errors.quantity)}
            disabled={isSending}
          />
          {errorText("quantity")}
        </label>

        <label className="quote-field">
          <span>Needed by (optional)</span>
          <input
            type="date"
            min={todayIso()}
            value={fields.requiredDate}
            onChange={update("requiredDate")}
            aria-invalid={Boolean(errors.requiredDate)}
            disabled={isSending}
          />
          {errorText("requiredDate")}
        </label>

        <label className="quote-field">
          <span>Budget in ₹ (optional)</span>
          <input
            type="number"
            min={0}
            step="1"
            value={fields.budgetRupees}
            onChange={update("budgetRupees")}
            aria-invalid={Boolean(errors.budgetRupees)}
            disabled={isSending}
          />
          {errorText("budgetRupees")}
        </label>

        <label className="quote-field quote-span-2">
          <span>Notes (optional)</span>
          <input
            value={fields.notes}
            onChange={update("notes")}
            maxLength={1000}
            placeholder="Colour, finish, delivery details"
            disabled={isSending}
          />
        </label>
      </div>

      <div className="quote-file">
        {attachedFiles?.length ? (
          <ul className="quote-file-list">
            {attachedFiles.map((item, index) => (
              <li key={`${item.name}-${index}`}>
                <FileUp size={16} /> <strong>{item.name}</strong> ({formatSize(item.size)})
              </li>
            ))}
          </ul>
        ) : file ? (
          <p>
            <FileUp size={16} /> <strong>{file.name}</strong> ({formatSize(file.size)})
            {allowFileUpload && !attachedFile && (
              <button type="button" className="quote-link" onClick={() => setFile(null)} disabled={isSending}>
                Remove
              </button>
            )}
          </p>
        ) : allowFileUpload ? (
          <label className="quote-file-picker">
            <FileUp size={16} />
            Attach a design file (optional, up to 20 MB)
            <input
              type="file"
              accept={QUOTE_FILE_EXTENSIONS.join(",")}
              onChange={chooseFile}
              disabled={isSending}
            />
          </label>
        ) : null}
        {errorText("file")}
      </div>

      {message && <p className="quote-message" role="alert">{message}</p>}

      <div className="quote-form-actions">
        {onCancel && (
          <button type="button" className="quote-secondary" onClick={onCancel} disabled={isSending}>
            Cancel
          </button>
        )}
        <button type="submit" className="quote-primary" disabled={isSending}>
          <Send size={16} />
          {isSending ? ((file || attachedFiles?.length) && progress < 100 ? `Uploading ${progress}%` : "Sending...") : "Send request"}
        </button>
      </div>
    </form>
  );
}
