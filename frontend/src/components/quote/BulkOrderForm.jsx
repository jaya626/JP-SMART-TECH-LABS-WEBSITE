import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { CircleCheck, FileUp, Send } from "lucide-react";

import "./QuoteRequestForm.css";

import useAuthSession from "../../hooks/useAuthSession";
import { useGstInvoices } from "../../queries/catalog";
import { getApiErrorMessage, isSignedIn } from "../../services/api";
import {
  MAX_QUOTE_FILE_BYTES,
  QUOTE_FILE_EXTENSIONS,
  submitQuoteRequest,
} from "../../services/quoteService";

export const BULK_MIN_QUANTITY = 20;
const BULK_MAX_QUANTITY = 100000;
const GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const PHONE_PATTERN = /^(\+91[\s-]?)?[6-9]\d{9}$/;

const todayIso = () => new Date().toISOString().slice(0, 10);

/**
 * Bulk order enquiry. Sent as a custom request (service "bulk-order"), so
 * it appears in the seller's Custom Studio and the customer's My Requests.
 *
 * product: optional { id, name } when opened from a product page.
 */
export default function BulkOrderForm({ product = null }) {
  const location = useLocation();
  const session = useAuthSession();
  const gstInvoices = useGstInvoices();
  const role = session?.profile?.role;

  const [fields, setFields] = useState({
    productName: product?.name || "",
    quantity: "",
    description: "",
    companyName: "",
    gstin: "",
    phone: session?.profile?.phone || "",
    deliveryCity: "",
    requiredDate: "",
    budgetRupees: "",
  });
  const [file, setFile] = useState(null);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [progress, setProgress] = useState(0);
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
    const gstin = fields.gstin.trim().toUpperCase();

    if (fields.productName.trim().length < 3) next.productName = "Tell us which product you need (3+ characters).";
    if (!Number.isInteger(quantity) || quantity < BULK_MIN_QUANTITY || quantity > BULK_MAX_QUANTITY) {
      next.quantity = `Bulk orders are ${BULK_MIN_QUANTITY} to ${BULK_MAX_QUANTITY.toLocaleString("en-IN")} pieces.`;
    }
    if (fields.description.trim().length < 10) next.description = "Add a few details (10+ characters).";
    if (gstin && !GSTIN_PATTERN.test(gstin)) next.gstin = "Enter a valid 15-character GSTIN.";
    if (!PHONE_PATTERN.test(fields.phone.trim())) next.phone = "Enter a 10-digit mobile number so we can call you.";
    if (fields.requiredDate && fields.requiredDate < todayIso()) next.requiredDate = "Pick today or a later date.";
    if (fields.budgetRupees !== "" && !(Number(fields.budgetRupees) >= 0)) next.budgetRupees = "Enter a valid amount.";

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
      const productName = fields.productName.trim();
      const request = await submitQuoteRequest(
        {
          service: "bulk-order",
          title: `Bulk order: ${productName}`.slice(0, 200),
          description: fields.description.trim(),
          quantity: fields.quantity,
          productId: product?.id,
          productName,
          companyName: fields.companyName.trim(),
          gstin: fields.gstin.trim().toUpperCase(),
          phone: fields.phone.trim(),
          deliveryCity: fields.deliveryCity.trim(),
          requiredDate: fields.requiredDate,
          budgetRupees: fields.budgetRupees,
        },
        file,
        setProgress
      );

      setSent(request);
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

  if (!isSignedIn(session)) {
    return (
      <div className="quote-form quote-form-gate">
        <h2>Log in to send a bulk order enquiry</h2>
        <p>We&apos;ll keep your enquiry and quotation in your account.</p>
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
        <p>Bulk order enquiries are sent from a customer account.</p>
      </div>
    );
  }

  if (sent) {
    return (
      <div className="quote-form quote-form-done" role="status">
        <CircleCheck size={34} />
        <h2>Enquiry sent!</h2>
        <p>
          Your bulk order enquiry <strong>{sent.request_number}</strong> is with our team. We&apos;ll
          send you a quotation with bulk pricing, usually within 1-2 working days.
        </p>
        <div className="quote-form-actions">
          <Link to="/customer-account?section=requests" className="quote-primary">View my requests</Link>
          <Link to="/shop" className="quote-secondary">Continue shopping</Link>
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
          <span>Product *</span>
          <input
            value={fields.productName}
            onChange={update("productName")}
            maxLength={200}
            placeholder="e.g. Sensor Mounting Bracket, custom keychains"
            aria-invalid={Boolean(errors.productName)}
            disabled={isSending || Boolean(product)}
          />
          {product && <small className="quote-hint">From the product page</small>}
          {errorText("productName")}
        </label>

        <label className="quote-field">
          <span>Quantity * (min {BULK_MIN_QUANTITY})</span>
          <input
            type="number"
            min={BULK_MIN_QUANTITY}
            max={BULK_MAX_QUANTITY}
            value={fields.quantity}
            onChange={update("quantity")}
            placeholder="e.g. 100"
            aria-invalid={Boolean(errors.quantity)}
            disabled={isSending}
          />
          {errorText("quantity")}
        </label>

        <label className="quote-field">
          <span>Mobile number *</span>
          <input
            type="tel"
            value={fields.phone}
            onChange={update("phone")}
            maxLength={16}
            placeholder="10-digit mobile"
            aria-invalid={Boolean(errors.phone)}
            disabled={isSending}
          />
          {errorText("phone")}
        </label>

        <label className="quote-field quote-span-2">
          <span>Details *</span>
          <textarea
            value={fields.description}
            onChange={update("description")}
            maxLength={2000}
            rows={4}
            placeholder="Colours, material, branding or logo, packaging, delivery schedule..."
            aria-invalid={Boolean(errors.description)}
            disabled={isSending}
          />
          {errorText("description")}
        </label>

        <label className="quote-field">
          <span>Company name (optional)</span>
          <input
            value={fields.companyName}
            onChange={update("companyName")}
            maxLength={150}
            disabled={isSending}
          />
        </label>

        <label className="quote-field">
          <span>{gstInvoices ? "GSTIN (optional, for GST invoice)" : "GSTIN (optional)"}</span>
          <input
            value={fields.gstin}
            onChange={update("gstin")}
            maxLength={15}
            placeholder="22AAAAA0000A1Z5"
            style={{ textTransform: "uppercase" }}
            aria-invalid={Boolean(errors.gstin)}
            disabled={isSending}
          />
          {errorText("gstin")}
        </label>

        <label className="quote-field">
          <span>Delivery city (optional)</span>
          <input
            value={fields.deliveryCity}
            onChange={update("deliveryCity")}
            maxLength={100}
            disabled={isSending}
          />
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

        <label className="quote-field quote-span-2">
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
      </div>

      <div className="quote-file">
        {file ? (
          <p>
            <FileUp size={16} /> <strong>{file.name}</strong>
            <button type="button" className="quote-link" onClick={() => setFile(null)} disabled={isSending}>
              Remove
            </button>
          </p>
        ) : (
          <label className="quote-file-picker">
            <FileUp size={16} />
            Attach a logo, design or reference file (optional, up to 20 MB)
            <input type="file" accept={QUOTE_FILE_EXTENSIONS.join(",")} onChange={chooseFile} disabled={isSending} />
          </label>
        )}
        {errorText("file")}
      </div>

      {message && <p className="quote-message" role="alert">{message}</p>}

      <div className="quote-form-actions">
        <button type="submit" className="quote-primary" disabled={isSending}>
          <Send size={16} />
          {isSending ? (file && progress < 100 ? `Uploading ${progress}%` : "Sending...") : "Get bulk pricing"}
        </button>
      </div>
    </form>
  );
}
