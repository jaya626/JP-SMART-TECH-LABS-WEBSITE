import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, FileText, FileUp, Loader2, PenTool, RefreshCw, ShoppingCart } from "lucide-react";

import { getApiErrorMessage } from "../../services/api";
import {
  acceptQuotation, askQuotationChanges, getMyQuoteRequests, getQuoteRequestInvoice, getQuoteRequestQuotation,
} from "../../services/quoteService";
import { downloadBillPdf, openBillPdf } from "../../utils/billPdf";
import { formatRupeeAmount } from "../../utils/money";

// ==========================================
// MY CUSTOM PRINT REQUESTS
// Requests sent from the customise, bulk order and quotation pages. Once the
// quotation is ready the customer accepts it here: it goes into the cart and
// is ordered like any other product.
// ==========================================

const STATUS_LABELS = {
  submitted: "Submitted",
  under_review: "Under review",
  quoted: "Quotation ready",
  approved: "Approved",
  in_progress: "In progress",
  completed: "Completed",
  rejected: "Declined",
  cancelled: "Cancelled",
};

// The bill is ready once the quotation is approved.
const BILLED_STATUSES = ["approved", "in_progress", "completed"];

const DOCUMENTS = {
  quotation: { label: "Download quotation", load: getQuoteRequestQuotation, statuses: ["quoted", ...BILLED_STATUSES] },
  bill: { label: "Download bill", load: getQuoteRequestInvoice, statuses: BILLED_STATUSES },
};

const formatRupees = (paise) =>
  paise === null || paise === undefined
    ? "—"
    : `₹${formatRupeeAmount(Number(paise) / 100)}`;

const formatDate = (value) =>
  value
    ? new Date(value).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" })
    : "—";

function Quotation({ request, onChanged }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [asking, setAsking] = useState(false);
  const [message, setMessage] = useState("");

  const quotation = request.requirements?.quotation || {};
  const lines = request.quotation_lines || [];
  const open = request.status === "quoted";
  const expired = open && quotation.validUntil && new Date(quotation.validUntil) < new Date();

  const run = async (name, action, fallback) => {
    setBusy(name);
    setError("");
    try {
      await action();
    } catch (actionError) {
      setError(getApiErrorMessage(actionError, fallback));
    } finally {
      setBusy("");
    }
  };
  const view = () => run("view", () => openBillPdf(() => getQuoteRequestQuotation(request.id)), "Unable to open the quotation. Please try again.");
  const accept = () => run("accept", async () => {
    await acceptQuotation(request.id);
    navigate("/cart");
  }, "Unable to add it to your cart. Please try again.");
  const ask = (event) => {
    event.preventDefault();
    run("ask", async () => {
      await askQuotationChanges(request.id, message.trim());
      await onChanged();
    }, "Unable to send your message. Please try again.");
  };

  return (
    <section className="account-quotation" aria-label={`Quotation for ${request.title}`}>
      <div className="account-quotation-head">
        <h4>Your quotation</h4>
        <button type="button" onClick={view} disabled={Boolean(busy)}>
          {busy === "view" ? <Loader2 size={15} className="account-spin" /> : <Eye size={15} />} View PDF
        </button>
      </div>

      <ul>
        {lines.map((line, index) => (
          <li key={index}>
            {line.image_url && <img src={line.image_url} alt="" />}
            <div>
              <strong>{line.name}</strong>
              <span>{[line.material, `${line.quantity} × ${formatRupees(line.unit_price_paise)}`].filter(Boolean).join(" · ")}</span>
            </div>
            <b>{formatRupees(line.line_total_paise)}</b>
          </li>
        ))}
        <li><div><span>Delivery</span></div><b>{quotation.deliveryChargePaise > 0 ? formatRupees(quotation.deliveryChargePaise) : "Free"}</b></li>
        <li className="total"><div><strong>Total</strong></div><b>{formatRupees(request.quoted_price_paise)}</b></li>
      </ul>

      {quotation.message && <p className="account-quotation-message">{quotation.message}</p>}

      {open && (
        <div className="account-quotation-answer">
          {expired ? (
            <p><strong>This quotation has expired.</strong> Ask us for a new one.</p>
          ) : request.in_cart ? (
            <p><strong>It is in your cart.</strong> Place the order and we start making it.</p>
          ) : (
            <p>
              <strong>Shall we go ahead?</strong>
              {" "}We add it to your cart and you place the order.
              {quotation.validUntil && ` Valid until ${formatDate(quotation.validUntil)}.`}
            </p>
          )}
          <div className="account-quotation-buttons">
            {!expired && (request.in_cart
              ? <Link className="primary" to="/cart"><ShoppingCart size={16} /> Go to cart</Link>
              : (
                <button type="button" className="primary" onClick={accept} disabled={Boolean(busy)}>
                  {busy === "accept" ? <Loader2 size={16} className="account-spin" /> : <ShoppingCart size={16} />} Yes, add to cart
                </button>
              ))}
            {!asking && (
              <button type="button" onClick={() => setAsking(true)} disabled={Boolean(busy)}>
                {expired ? "Ask for a new quotation" : "Ask for changes"}
              </button>
            )}
          </div>
          {asking && (
            <form onSubmit={ask}>
              <label htmlFor={`ask-${request.id}`}>{expired ? "Your message" : "What should we change?"}</label>
              <textarea id={`ask-${request.id}`} rows={3} maxLength={1000} required value={message}
                onChange={(event) => setMessage(event.target.value)} />
              <div className="account-quotation-buttons">
                <button type="submit" className="primary" disabled={Boolean(busy) || !message.trim()}>
                  {busy === "ask" && <Loader2 size={16} className="account-spin" />} Send
                </button>
                <button type="button" onClick={() => setAsking(false)} disabled={Boolean(busy)}>Cancel</button>
              </div>
            </form>
          )}
        </div>
      )}
      {error && <p className="account-request-reason" role="alert">{error}</p>}
    </section>
  );
}

export default function RequestsSection() {
  const [requests, setRequests] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  // The PDF being made, or the last one that failed.
  const [download, setDownload] = useState({ id: null, type: null, busy: false, error: "" });

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setIsLoading(true);
    setError("");

    try {
      setRequests(await getMyQuoteRequests());
    } catch (loadError) {
      setError(getApiErrorMessage(loadError, "Unable to load your requests."));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const downloadDocument = async (id, type) => {
    setDownload({ id, type, busy: true, error: "" });
    try {
      await downloadBillPdf(await DOCUMENTS[type].load(id));
      setDownload({ id: null, type: null, busy: false, error: "" });
    } catch (downloadError) {
      setDownload({ id, type, busy: false, error: getApiErrorMessage(downloadError, `Unable to download the ${type}. Please try again.`) });
    }
  };

  return (
    <div className="orders-table-card">
      <div className="orders-table-heading">
        <div>
          <h3>My Requests</h3>
          <p>Your quotation, bulk order and customise requests, and our quotations for them.</p>
        </div>
        <Link to="/quote" className="account-request-new">
          <PenTool size={15} /> New request
        </Link>
      </div>

      {isLoading ? (
        <div className="account-state">
          <Loader2 size={26} className="account-spin" />
          <p>Loading your requests...</p>
        </div>
      ) : error ? (
        <div className="account-state error">
          <p>{error}</p>
          <button type="button" onClick={() => load()}>
            <RefreshCw size={15} /> Try Again
          </button>
        </div>
      ) : requests.length === 0 ? (
        <div className="account-state">
          <p>You haven't sent any requests yet.</p>
          <Link to="/quote" className="account-request-new">Request a quote</Link>
        </div>
      ) : (
        <ul className="account-request-list">
          {requests.map((request) => {
            const requirements = request.requirements || {};
            const askedChanges = request.status === "under_review" && requirements.quotation?.response?.answer === "changes";

            return (
              <li key={request.id} className="account-request">
                <div className="account-request-top">
                  <div>
                    <strong>
                      {requirements.service === "bulk-order" && (
                        <span className="account-request-bulk">Bulk order</span>
                      )}
                      {request.title}
                    </strong>
                    <span>{request.request_number} · Sent {formatDate(request.submitted_at || request.created_at)}</span>
                  </div>
                  <span className={`account-request-status status-${request.status}`}>
                    {request.order && request.status === "approved" ? "Ordered" : STATUS_LABELS[request.status] || request.status}
                  </span>
                </div>

                <p>{request.description}</p>

                <div className="account-request-meta">
                  {requirements.material && <span>Material: {requirements.material}</span>}
                  {requirements.quantity && <span>Qty: {requirements.quantity}</span>}
                  {requirements.bulk?.companyName && <span>Company: {requirements.bulk.companyName}</span>}
                  {requirements.fileName && (
                    <span><FileUp size={13} /> {requirements.fileName}</span>
                  )}
                  {request.estimated_budget_paise != null && (
                    <span>Your budget: {formatRupees(request.estimated_budget_paise)}</span>
                  )}
                </div>

                {request.quoted_price_paise > 0 && DOCUMENTS.quotation.statuses.includes(request.status) && (
                  <Quotation request={request} onChanged={() => load({ silent: true })} />
                )}
                {askedChanges && (
                  <p className="account-request-quote">
                    You asked: {requirements.quotation.response.message} <strong>We will send you a new quotation.</strong>
                  </p>
                )}
                {request.order && (
                  <p className="account-request-quote">
                    Order <strong>{request.order.order_number}</strong>.{" "}
                    <Link to="/customer-account?section=orders">See it in My Orders</Link>, with its bill.
                  </p>
                )}

                {request.quoted_price_paise > 0 && DOCUMENTS.quotation.statuses.includes(request.status) && (
                  <div className="account-request-documents">
                    {Object.entries(DOCUMENTS).filter(([type, { statuses }]) =>
                      // An order has its own bill.
                      statuses.includes(request.status) && !(type === "bill" && request.order)).map(([type, { label }]) => (
                      <button
                        key={type}
                        type="button"
                        className="account-request-new account-request-bill"
                        onClick={() => downloadDocument(request.id, type)}
                        disabled={download.busy}
                      >
                        {download.busy && download.id === request.id && download.type === type
                          ? <Loader2 size={15} className="account-spin" />
                          : <FileText size={15} />}
                        {label}
                      </button>
                    ))}
                  </div>
                )}
                {download.error && download.id === request.id && (
                  <p className="account-request-reason" role="alert">{download.error}</p>
                )}

                {request.status === "rejected" && request.rejection_reason && (
                  <p className="account-request-reason">Reason: {request.rejection_reason}</p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
