import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FileText, FileUp, Loader2, PenTool, RefreshCw } from "lucide-react";

import { getApiErrorMessage } from "../../services/api";
import { getMyQuoteRequests, getQuoteRequestInvoice } from "../../services/quoteService";
import { downloadBillPdf } from "../../utils/billPdf";
import { formatRupeeAmount } from "../../utils/money";

// ==========================================
// MY CUSTOM PRINT REQUESTS
// Requests sent from the 3D customizer or the quote page, and the
// seller's quotation once it is ready.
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

const formatRupees = (paise) =>
  paise === null || paise === undefined
    ? "—"
    : `₹${formatRupeeAmount(Number(paise) / 100)}`;

const formatDate = (value) =>
  value
    ? new Date(value).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" })
    : "—";

export default function RequestsSection() {
  const [requests, setRequests] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [bill, setBill] = useState({ id: null, busy: false, error: "" });

  const load = useCallback(async () => {
    setIsLoading(true);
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

  const downloadBill = async (id) => {
    setBill({ id, busy: true, error: "" });
    try {
      await downloadBillPdf(await getQuoteRequestInvoice(id));
      setBill({ id: null, busy: false, error: "" });
    } catch (billError) {
      setBill({ id, busy: false, error: getApiErrorMessage(billError, "Unable to download the bill. Please try again.") });
    }
  };

  return (
    <div className="orders-table-card">
      <div className="orders-table-heading">
        <div>
          <h3>Custom Print Requests</h3>
          <p>Your quote requests and the prices we sent you.</p>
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
          <button type="button" onClick={load}>
            <RefreshCw size={15} /> Try Again
          </button>
        </div>
      ) : requests.length === 0 ? (
        <div className="account-state">
          <p>You haven't sent any custom print requests yet.</p>
          <Link to="/quote" className="account-request-new">Request a quote</Link>
        </div>
      ) : (
        <ul className="account-request-list">
          {requests.map((request) => {
            const requirements = request.requirements || {};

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
                    {STATUS_LABELS[request.status] || request.status}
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

                {request.quoted_price_paise != null && (
                  <p className="account-request-quote">
                    Our quotation: <strong>{formatRupees(request.quoted_price_paise)}</strong>
                    {requirements.quotation?.validUntil &&
                      ` · valid until ${formatDate(requirements.quotation.validUntil)}`}
                    .{!BILLED_STATUSES.includes(request.status) && " Reply to our email or WhatsApp us to go ahead."}
                  </p>
                )}

                {BILLED_STATUSES.includes(request.status) && request.quoted_price_paise > 0 && (
                  <button
                    type="button"
                    className="account-request-new account-request-bill"
                    onClick={() => downloadBill(request.id)}
                    disabled={bill.busy}
                  >
                    {bill.busy && bill.id === request.id ? <Loader2 size={15} className="account-spin" /> : <FileText size={15} />}
                    Download bill
                  </button>
                )}
                {bill.error && bill.id === request.id && (
                  <p className="account-request-reason" role="alert">{bill.error}</p>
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
