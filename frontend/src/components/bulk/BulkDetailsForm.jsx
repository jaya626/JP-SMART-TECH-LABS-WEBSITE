import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowLeft, CircleCheck, Send } from "lucide-react";

import "../quote/QuoteRequestForm.css";

import useAuthSession from "../../hooks/useAuthSession";
import { useGstInvoices } from "../../queries/catalog";
import { getApiErrorMessage, isSignedIn } from "../../services/api";
import { submitQuoteRequest } from "../../services/quoteService";
import ReferenceFiles from "../quote/ReferenceFiles";
import { BULK_MAX_QUANTITY, BULK_MIN_QUANTITY } from "./bulkOrder";

const GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const PHONE_PATTERN = /^(\+91[\s-]?)?[6-9]\d{9}$/;
const todayIso = () => new Date().toISOString().slice(0, 10);

/**
 * The last step of a bulk order: who it is for, and what we should know.
 * Sent as a custom request (service "bulk-order"), so it appears in the
 * seller's Custom Studio and the customer's My Requests.
 *
 * kind:  "products"  shop products ("items", with "names" for the title)
 *        "models"    3D files from the customise tool ("models" and "defaults")
 *        "idea"      no 3D file: words, pictures, videos or a link
 */
export default function BulkDetailsForm({ kind, items = [], names = [], models = [], defaults = {}, getPicture = null, onSent, onBack }) {
  const location = useLocation();
  const session = useAuthSession();
  const gstInvoices = useGstInvoices();
  const custom = kind !== "products";

  const [fields, setFields] = useState({
    title: "",
    quantity: defaults.quantity || "",
    description: defaults.description || "",
    referenceLink: "",
    phone: session?.profile?.phone || "",
    companyName: "",
    gstin: "",
    deliveryCity: "",
    requiredDate: "",
    budgetRupees: "",
  });
  const [references, setReferences] = useState([]);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [progress, setProgress] = useState(0);
  const [sent, setSent] = useState(null);

  const update = (field) => (event) => {
    setFields((current) => ({ ...current, [field]: event.target.value }));
    setErrors((current) => ({ ...current, [field]: "" }));
  };

  const validate = () => {
    const next = {};
    const quantity = Number(fields.quantity);
    const gstin = fields.gstin.trim().toUpperCase();
    const text = fields.description.trim();

    if (kind === "idea" && fields.title.trim().length < 3) next.title = "Give it a short name (3+ characters).";
    if (custom && (!Number.isInteger(quantity) || quantity < BULK_MIN_QUANTITY || quantity > BULK_MAX_QUANTITY)) {
      next.quantity = kind === "models"
        ? `Bulk orders start at ${BULK_MIN_QUANTITY} pieces in total. Go back and raise the quantity.`
        : `Bulk orders are ${BULK_MIN_QUANTITY} to ${BULK_MAX_QUANTITY.toLocaleString("en-IN")} pieces.`;
    }
    if (kind === "idea" && text.length < 10 && !references.length && !fields.referenceLink.trim()) {
      next.description = "Describe it (10+ characters), or add a photo, video or link.";
    }
    if (fields.referenceLink.trim() && !/^https?:\/\/\S+\.\S+/i.test(fields.referenceLink.trim())) {
      next.referenceLink = "Paste the full link, starting with https://";
    }
    if (gstin && !GSTIN_PATTERN.test(gstin)) next.gstin = "Enter a valid 15-character GSTIN.";
    if (!PHONE_PATTERN.test(fields.phone.trim())) next.phone = "Enter a 10-digit mobile number so we can call you.";
    if (fields.requiredDate && fields.requiredDate < todayIso()) next.requiredDate = "Pick today or a later date.";
    if (fields.budgetRupees !== "" && !(Number(fields.budgetRupees) >= 0)) next.budgetRupees = "Enter a valid amount.";
    return next;
  };

  const requestFields = () => {
    const text = fields.description.trim();
    if (kind === "products") {
      const list = items.map((item, index) => `- ${names[index]}: ${item.quantity} pieces`).join("\n");
      return {
        title: `Bulk order: ${names.length === 1 ? names[0] : `${names.length} products`}`.slice(0, 200),
        description: `Bulk order for:\n${list}${text ? `\n\n${text}` : ""}`.slice(0, 2000),
        items: JSON.stringify(items),
        quantity: items.reduce((sum, item) => sum + item.quantity, 0),
      };
    }
    const shared = { quantity: fields.quantity, referenceLink: fields.referenceLink.trim(), budgetRupees: fields.budgetRupees };
    if (kind === "models") {
      return { ...defaults, ...shared, description: text.length >= 10 ? text : defaults.description };
    }
    return {
      ...shared,
      title: `Bulk order: ${fields.title.trim()}`.slice(0, 200),
      description: text.length >= 10 ? text : [text, "Please see the attached reference."].filter(Boolean).join(" "),
    };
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
      // Models first: their settings ("parts") are matched by position.
      const files = [...models, ...references];
      const request = await submitQuoteRequest(
        {
          ...requestFields(),
          service: "bulk-order",
          phone: fields.phone.trim(),
          companyName: fields.companyName.trim(),
          gstin: fields.gstin.trim().toUpperCase(),
          deliveryCity: fields.deliveryCity.trim(),
          requiredDate: fields.requiredDate,
        },
        files.length ? files : null,
        setProgress,
        picture
      );
      setSent(request);
      onSent?.(request);
    } catch (error) {
      const fieldErrors = {};
      (error?.data?.errors || []).forEach(({ field, message: text }) => {
        if (field && !fieldErrors[field]) fieldErrors[field] = text;
      });
      setErrors(fieldErrors);
      // Problems with fields that are not on this form are shown in words.
      const hidden = Object.entries(fieldErrors).filter(([field]) => !(field in fields)).map(([, text]) => text);
      setMessage(hidden.join(" ") || (Object.keys(fieldErrors).length ? "Please correct the highlighted fields." : getApiErrorMessage(error)));
    } finally {
      setIsSending(false);
    }
  };

  const back = onBack && (
    <button type="button" className="quote-secondary" onClick={onBack} disabled={isSending}>
      <ArrowLeft size={16} /> Back
    </button>
  );

  if (!isSignedIn(session)) {
    return (
      <div className="quote-form quote-form-gate">
        <h3>Log in to send your request</h3>
        <p>
          We&apos;ll keep your request and quotation in your account.
          {kind === "products" ? " The products you chose stay selected." : ""}
          {kind === "models" ? " You will need to add your files again afterwards." : ""}
        </p>
        <div className="quote-form-actions">
          {back}
          <Link to="/login" state={{ from: location }} className="quote-primary">Log in</Link>
          <Link to="/register" state={{ from: location }} className="quote-secondary">Create account</Link>
        </div>
      </div>
    );
  }

  if (session?.profile?.role !== "customer") {
    return (
      <div className="quote-form quote-form-gate">
        <h3>Customer account needed</h3>
        <p>Bulk order requests are sent from a customer account.</p>
        {back}
      </div>
    );
  }

  if (sent) {
    return (
      <div className="quote-form quote-form-done" role="status">
        <CircleCheck size={34} />
        <h3>Request sent!</h3>
        <p>
          Your bulk order request <strong>{sent.request_number}</strong> is with our team. We&apos;ll
          send you a quotation, usually within 1-2 working days.
        </p>
        <div className="quote-form-actions">
          <Link to="/customer-account?section=requests" className="quote-primary">View my requests</Link>
          <Link to="/shop" className="quote-secondary">Continue shopping</Link>
        </div>
      </div>
    );
  }

  // A labelled box with its error. Called as a function, so typing keeps focus.
  const field = (name, label, props = {}, wide = false) => {
    const { as: Box = "input", ...rest } = props;
    return (
      <label className={`quote-field${wide ? " quote-span-2" : ""}`}>
        <span>{label}</span>
        <Box value={fields[name]} onChange={update(name)} aria-invalid={Boolean(errors[name])} disabled={isSending} {...rest} />
        {errors[name] && <small className="quote-error" role="alert">{errors[name]}</small>}
      </label>
    );
  };

  return (
    <form className="quote-form" onSubmit={handleSubmit} noValidate>
      <div className="quote-grid">
        {kind === "idea" && field("title", "What do you need? *", { maxLength: 180, placeholder: "e.g. Keychains with our college logo" })}
        {custom && field("quantity", kind === "models" ? "Pieces in total" : `Quantity * (min ${BULK_MIN_QUANTITY})`, {
          type: "number", min: BULK_MIN_QUANTITY, max: BULK_MAX_QUANTITY, placeholder: "e.g. 100", readOnly: kind === "models",
        })}
        {field("description", kind === "products" ? "Anything we should know? (optional)" : kind === "idea" ? "Describe it in your words" : "Details", {
          as: "textarea",
          rows: 4,
          maxLength: kind === "products" ? 800 : 2000,
          placeholder: kind === "products"
            ? "Colours, branding or logo, packaging, delivery schedule..."
            : "Size, colour, material, where it will be used, logo or packaging...",
        }, true)}
      </div>

      {custom && (
        <ReferenceFiles
          files={references}
          onChange={setReferences}
          others={models}
          disabled={isSending}
          label="Add reference photos or a video"
        />
      )}

      <div className="quote-grid">
        {custom && field("referenceLink", "Link to a video or design (optional)", {
          type: "url", maxLength: 500, placeholder: "https://... (YouTube, Instagram, Google Drive)",
        }, true)}
        {field("phone", "Mobile number *", { type: "tel", maxLength: 16, placeholder: "10-digit mobile", autoComplete: "tel" })}
        {field("deliveryCity", "Delivery city (optional)", { maxLength: 100 })}
        {field("companyName", "Company or organisation (optional)", { maxLength: 150, autoComplete: "organization" })}
        {field("gstin", gstInvoices ? "GSTIN (optional, for GST invoice)" : "GSTIN (optional)", {
          maxLength: 15, placeholder: "22AAAAA0000A1Z5", style: { textTransform: "uppercase" },
        })}
        {field("requiredDate", "Needed by (optional)", { type: "date", min: todayIso() })}
        {custom && field("budgetRupees", "Budget in ₹ (optional)", { type: "number", min: 0, step: 1 })}
      </div>

      {message && <p className="quote-message" role="alert">{message}</p>}

      <div className="quote-form-actions">
        {back}
        <button type="submit" className="quote-primary" disabled={isSending}>
          <Send size={16} />
          {isSending
            ? models.length + references.length > 0 && progress < 100 ? `Uploading ${progress}%` : "Sending..."
            : "Send request"}
        </button>
      </div>
    </form>
  );
}
