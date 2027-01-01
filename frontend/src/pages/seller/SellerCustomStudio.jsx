import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Search,
  Eye,
  FileText,
  ArrowLeft,
  Download,
  FileBox,
  IndianRupee,
  Clock,
  CheckCircle,
  Printer,
  Send,
  ClipboardList,
  Filter,
  Reply,
  RefreshCw,
} from "lucide-react";

import { Link, useSearchParams } from "react-router-dom";

import "../../styles/seller/seller-custom-studio.css";
import {
  getCustomRequests,
  updateCustomRequest,
  getCustomRequestFileUrl,
  getCustomRequestInvoice,
  getCustomRequestQuotation,
} from "../../services/sellerService";
import { getApiErrorMessage } from "../../services/api";
import { downloadBillPdf } from "../../utils/billPdf";
import { formatDate, formatRupees } from "../../utils/sellerFormat";
import { REQUEST_SOURCES, requestSource } from "../../utils/requestSource";
import { formatFileSize, requestDetails } from "../../utils/requestDetails";
import { createRequestPdf, requestPdfName } from "../../utils/requestPdf";
import QuotationEditor from "../../components/seller/QuotationEditor";
import RequestInfo, { loadPhotoLinks } from "../../components/seller/RequestInfo";
import { SellerError, SellerLoading, SellerNotice } from "../../components/seller/SellerState";

/* =========================================
   STATUSES (match the backend)
========================================= */

const STATUS_LABELS = {
  submitted: "Pending Review",
  under_review: "Under Review",
  quoted: "Quotation Sent",
  approved: "Approved",
  in_progress: "Printing",
  completed: "Completed",
  rejected: "Rejected",
  cancelled: "Cancelled",
};

const STATUS_CLASSES = {
  submitted: "pending",
  under_review: "quality",
  quoted: "quoted",
  approved: "approved",
  in_progress: "printing",
  completed: "completed",
  rejected: "rejected",
  cancelled: "rejected",
};

// Same transitions the backend allows. "quoted" is reached through the quotation form.
const NEXT_STATUSES = {
  submitted: ["under_review", "rejected", "cancelled"],
  under_review: ["rejected", "cancelled"],
  quoted: ["approved", "under_review", "rejected", "cancelled"],
  approved: ["in_progress", "cancelled"],
  in_progress: ["completed", "cancelled"],
  completed: [],
  rejected: ["under_review"],
  cancelled: [],
};

const ACTION_LABELS = {
  under_review: "Start Review",
  approved: "Customer Approved",
  in_progress: "Start Printing",
  completed: "Mark Completed",
  rejected: "Reject",
  cancelled: "Cancel Request",
};

const APPROVAL_LABELS = {
  submitted: "Not Sent",
  under_review: "Not Sent",
  quoted: "Waiting for the customer",
  approved: "Approved",
  in_progress: "Approved",
  completed: "Approved",
  rejected: "Rejected",
  cancelled: "Cancelled",
};

const QUOTABLE = ["submitted", "under_review", "quoted"];
// The customer agreed to the price, so there is a bill.
const BILLED = ["approved", "in_progress", "completed"];
// The price was sent, so there is a quotation.
const QUOTED = ["quoted", ...BILLED];

/* =========================================
   VIEW MODEL
========================================= */

// Customer forms may nest print settings; read them defensively.
const pick = (source, ...keys) => {
  for (const key of keys) {
    const value = source?.[key] ?? source?.settings?.[key];
    if (value !== undefined && value !== null && value !== "") return value;
  }
  return null;
};

const toViewRequest = (request) => {
  const requirements = request.requirements || {};
  const quotation = requirements.quotation || {};
  const fileName = request.attachment_path
    ? request.attachment_path.split("/").pop()
    : pick(requirements, "fileName", "file_name");
  const extension = fileName && fileName.includes(".") ? fileName.split(".").pop().toUpperCase() : null;

  return {
    id: request.id,
    number: request.request_number || request.id.slice(0, 8).toUpperCase(),
    customer: request.customer?.name || "Customer",
    email: request.customer?.email || "",
    phone: request.customer?.phone || "",
    project: request.title || request.services?.name || "Custom print request",
    material: pick(requirements, "material") || "—",
    color: pick(requirements, "color", "colour"),
    quantity: pick(requirements, "quantity", "qty") || 1,
    hasFile: Boolean(request.attachment_path),
    fileName,
    fileType: extension,
    fileSize: pick(requirements, "fileSize", "file_size"),
    quotedPaise: request.quoted_price_paise,
    // Quotations from before they had lines hold only amounts.
    quotedLines: quotation.lines || null,
    deliveryPaise: quotation.deliveryChargePaise || 0,
    validUntil: quotation.validUntil || null,
    response: quotation.response || null,
    order: request.order || null,
    status: request.status,
    sellerNotes: request.seller_notes || "",
    rejectionReason: request.rejection_reason || "",
    submittedAt: request.submitted_at || request.created_at,
    source: requestSource(requirements),
    raw: request,
  };
};

// Which page the request was sent from.
function SourceBadge({ source }) {
  return <span className={`custom-source ${source}`}>{REQUEST_SOURCES[source]}</span>;
}

/* =========================================
   MAIN COMPONENT
========================================= */

export default function SellerCustomStudio() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [sourceFilter, setSourceFilter] = useState("All");
  // A request and its quotation open as pages of their own, so the Back button,
  // a refresh and a link all work: ?request=<id> and ?request=<id>&respond=1
  const [params, setParams] = useSearchParams();
  const selectedId = params.get("request");

  const [notesDraft, setNotesDraft] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");

  const selectedRequest = requests.find((item) => item.id === selectedId) || null;
  const responding = params.has("respond") && QUOTABLE.includes(selectedRequest?.status);

  const showNotice = (text, type = "success") => setNotice({ type, text });
  const clearNotice = useCallback(() => setNotice(null), []);

  /* =========================================
     LOAD
  ========================================= */

  const loadPage = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const data = await getCustomRequests();
      setRequests((data || []).map(toViewRequest));
    } catch (error) {
      setLoadError(getApiErrorMessage(error, "Unable to load custom requests."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPage();
  }, [loadPage]);

  const replaceRequest = (saved) => {
    setRequests((current) =>
      current.map((item) =>
        // The update response has no customer, service or order; keep those.
        item.id === saved.id ? toViewRequest({ ...item.raw, ...saved }) : item
      )
    );
  };

  const saveChanges = async (requestId, changes, message) => {
    setBusy(true);
    try {
      const saved = await updateCustomRequest(requestId, changes);
      replaceRequest(saved);
      showNotice(message);
      return true;
    } catch (error) {
      showNotice(getApiErrorMessage(error, "Unable to update the request."), "error");
      return false;
    } finally {
      setBusy(false);
    }
  };

  /* =========================================
     SEARCH AND FILTER
  ========================================= */

  const filteredRequests = useMemo(() => {
    const term = search.trim().toLowerCase();

    return requests.filter((request) => {
      const matchesSearch =
        !term ||
        [request.number, request.customer, request.email, request.project, request.material]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(term));

      const matchesStatus = statusFilter === "All" || request.status === statusFilter;

      const matchesSource = sourceFilter === "All" || request.source === sourceFilter;

      return matchesSearch && matchesStatus && matchesSource;
    });
  }, [requests, search, statusFilter, sourceFilter]);

  /* =========================================
     STATISTICS
  ========================================= */

  const countOf = (...statuses) => requests.filter((item) => statuses.includes(item.status)).length;

  const totalRequests = requests.length;
  const pendingRequests = countOf("submitted", "under_review");
  const quotationRequests = countOf("quoted");
  const activeRequests = countOf("approved", "in_progress");
  const completedRequests = countOf("completed");

  /* =========================================
     DETAILS
  ========================================= */

  const openDetails = (request) => setParams({ request: request.id });
  const closeDetails = () => setParams({});
  const openQuotation = (request) => setParams({ request: request.id, respond: "1" });

  const savedNotes = selectedRequest?.sellerNotes || "";
  useEffect(() => {
    setNotesDraft(savedNotes);
    setRejecting(false);
    setRejectionReason("");
  }, [selectedRequest?.id, savedNotes]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [selectedId, responding]);

  const downloadFile = async (request, fileIndex = 0) => {
    setBusy(true);
    try {
      const { url } = await getCustomRequestFileUrl(request.id, fileIndex);
      window.open(url, "_blank", "noopener");
    } catch (error) {
      showNotice(getApiErrorMessage(error, "Unable to download the file."), "error");
    } finally {
      setBusy(false);
    }
  };

  // type: "bill" or "quotation"
  const downloadDocument = async (request, type) => {
    setBusy(true);
    try {
      const load = type === "quotation" ? getCustomRequestQuotation : getCustomRequestInvoice;
      await downloadBillPdf(await load(request.id));
    } catch (error) {
      showNotice(getApiErrorMessage(error, `Unable to download the ${type}.`), "error");
    } finally {
      setBusy(false);
    }
  };

  const changeStatus = async (request, status) => {
    if (status === "rejected") {
      setRejecting(true);
      return;
    }

    if (status === "cancelled" && !window.confirm("Cancel this custom request? This cannot be undone.")) return;

    await saveChanges(request.id, { status }, `Request moved to ${STATUS_LABELS[status]}.`);
  };

  const confirmReject = async (event) => {
    event.preventDefault();
    const reason = rejectionReason.trim();
    if (!reason) {
      showNotice("Give a reason so the customer knows why.", "error");
      return;
    }

    const saved = await saveChanges(
      selectedRequest.id,
      { status: "rejected", rejectionReason: reason },
      "Request rejected."
    );
    if (saved) setRejecting(false);
  };

  const saveNotes = () =>
    saveChanges(selectedRequest.id, { sellerNotes: notesDraft.trim() }, "Internal notes saved.");

  // Everything the customer sent, as a PDF.
  const downloadInfo = async (request) => {
    setBusy(true);
    try {
      const details = requestDetails(request.raw);
      const pdf = await createRequestPdf(details, await loadPhotoLinks(request.id, details.files));
      pdf.save(requestPdfName(details.number));
    } catch (error) {
      showNotice(getApiErrorMessage(error, "Unable to make the PDF."), "error");
    } finally {
      setBusy(false);
    }
  };

  /* =========================================
     RENDER
  ========================================= */

  if (loading) {
    return (
      <div className="custom-studio-page">
        <SellerLoading label="Loading custom requests..." />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="custom-studio-page">
        <SellerError message={loadError} onRetry={loadPage} />
      </div>
    );
  }

  const nextStatuses = selectedRequest ? NEXT_STATUSES[selectedRequest.status] || [] : [];
  if (responding) {
    return (
      <div className="custom-studio-page">
        <QuotationEditor
          key={selectedRequest.id}
          request={selectedRequest}
          onClose={() => setParams({ request: selectedRequest.id }, { replace: true })}
          onSent={(saved) => {
            replaceRequest(saved);
            showNotice(`Quotation sent to ${selectedRequest.customer}. They can see it in My Requests.`);
            setParams({ request: saved.id }, { replace: true });
          }}
        />
      </div>
    );
  }

  if (selectedRequest) {
    return (
      <div className="custom-studio-page request-page">
        <button type="button" className="request-back" onClick={closeDetails}>
          <ArrowLeft size={17} /> All requests
        </button>
        <div className="request-page-heading">
          <SourceBadge source={selectedRequest.source} />
          <h1>{selectedRequest.project}</h1>
          <p>{selectedRequest.number}</p>
          <span className={`custom-status ${STATUS_CLASSES[selectedRequest.status] || "pending"}`}>
            {STATUS_LABELS[selectedRequest.status] || selectedRequest.status}
          </span>
        </div>

        <SellerNotice notice={notice} onClose={clearNotice} />

            <div className="request-columns">
              <div className="request-card">
              <RequestInfo
                requestId={selectedRequest.id}
                details={requestDetails(selectedRequest.raw)}
                onDownload={(index) => downloadFile(selectedRequest, index)}
                busy={busy}
              />

              </div>

              <div className="request-card">
              {/* QUOTATION */}

              <div className="custom-detail-section">
                <h3>
                  <IndianRupee size={17} />
                  Quotation Summary
                </h3>

                {selectedRequest.quotedPaise ? (
                  <div className="custom-price-list">
                    {(selectedRequest.quotedLines || []).map((line, index) => (
                      <div key={index}>
                        <span>{line.name} · {line.quantity} × {formatRupees(line.unitPaise)}</span>
                        <strong>{formatRupees(line.quantity * line.unitPaise)}</strong>
                      </div>
                    ))}
                    <div>
                      <span>Delivery Charge</span>
                      <strong>{formatRupees(selectedRequest.deliveryPaise)}</strong>
                    </div>
                    <div className="custom-price-total">
                      <span>Total Quotation</span>
                      <strong>{formatRupees(selectedRequest.quotedPaise)}</strong>
                    </div>
                  </div>
                ) : (
                  <p className="custom-description">No quotation has been prepared yet.</p>
                )}

                <div className="custom-approval-row">
                  <span>Customer Approval</span>
                  <strong>{APPROVAL_LABELS[selectedRequest.status] || "—"}</strong>
                </div>

                {selectedRequest.validUntil && (
                  <div className="custom-approval-row">
                    <span>Valid Until</span>
                    <strong>{formatDate(selectedRequest.validUntil)}</strong>
                  </div>
                )}

                {selectedRequest.response?.answer === "changes" && selectedRequest.status === "under_review" && (
                  <p className="seller-inline-note warning">
                    The customer asked for changes: {selectedRequest.response.message}
                  </p>
                )}

                {selectedRequest.order ? (
                  <p className="seller-inline-note">
                    The customer accepted and placed order <Link to="/seller/orders">{selectedRequest.order.order_number}</Link>.
                    This request follows that order.
                  </p>
                ) : selectedRequest.status === "quoted" && (
                  <p className="seller-inline-note">
                    {selectedRequest.response?.answer === "accepted"
                      ? "The customer accepted it and has it in their cart. The order is next."
                      : "The customer can accept it in My Requests and order it, or ask for changes."}
                    {" "}Use &quot;Customer Approved&quot; only when they pay you outside the website.
                  </p>
                )}
              </div>

              {/* PRODUCTION */}

              <div className="custom-detail-section">
                <h3>
                  <Printer size={17} />
                  Production Management
                </h3>

                {selectedRequest.status === "rejected" && selectedRequest.rejectionReason && (
                  <p className="seller-inline-note warning">
                    Rejected: {selectedRequest.rejectionReason}
                  </p>
                )}

                {selectedRequest.order ? null : nextStatuses.length > 0 ? (
                  <div className="custom-status-actions">
                    {nextStatuses.map((status) => (
                      <button
                        key={status}
                        type="button"
                        className={
                          status === "rejected" || status === "cancelled"
                            ? "custom-secondary-button danger"
                            : "custom-secondary-button"
                        }
                        onClick={() => changeStatus(selectedRequest, status)}
                        disabled={busy}
                      >
                        {ACTION_LABELS[status] || STATUS_LABELS[status]}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="custom-description">
                    This request is {STATUS_LABELS[selectedRequest.status]?.toLowerCase()} and cannot change further.
                  </p>
                )}

                {rejecting && (
                  <form className="custom-reject-form" onSubmit={confirmReject}>
                    <label className="custom-field-label">
                      Reason for rejection *
                      <textarea
                        value={rejectionReason}
                        maxLength={500}
                        placeholder="e.g. The model has walls thinner than our printers can handle."
                        onChange={(event) => setRejectionReason(event.target.value)}
                      />
                    </label>
                    <div className="custom-status-actions">
                      <button type="button" className="custom-secondary-button" onClick={() => setRejecting(false)}>
                        Back
                      </button>
                      <button type="submit" className="custom-primary-button" disabled={busy}>
                        Confirm Rejection
                      </button>
                    </div>
                  </form>
                )}

                <label className="custom-field-label">
                  Internal Notes
                  <textarea
                    value={notesDraft}
                    maxLength={2000}
                    placeholder="Add internal production notes..."
                    onChange={(event) => setNotesDraft(event.target.value)}
                  />
                </label>

                <button
                  type="button"
                  className="custom-secondary-button"
                  onClick={saveNotes}
                  disabled={busy || notesDraft.trim() === selectedRequest.sellerNotes}
                >
                  Save Notes
                </button>
              </div>
              </div>

            </div>

            <div className="request-actions">
              <button
                className="custom-secondary-button"
                onClick={() => downloadInfo(selectedRequest)}
                disabled={busy}
              >
                <Download size={16} />
                Download request PDF
              </button>

              {QUOTED.includes(selectedRequest.status) && selectedRequest.quotedPaise > 0 && (
                <button
                  className="custom-secondary-button"
                  onClick={() => downloadDocument(selectedRequest, "quotation")}
                  disabled={busy}
                >
                  <FileText size={16} />
                  Download quotation
                </button>
              )}

              {!selectedRequest.order && BILLED.includes(selectedRequest.status) && selectedRequest.quotedPaise > 0 && (
                <button
                  className="custom-primary-button"
                  onClick={() => downloadDocument(selectedRequest, "bill")}
                  disabled={busy}
                >
                  <FileText size={16} />
                  Download bill
                </button>
              )}

              {QUOTABLE.includes(selectedRequest.status) && (
                <button
                  className="custom-primary-button"
                  onClick={() => openQuotation(selectedRequest)}
                >
                  <Reply size={16} />
                  {selectedRequest.status === "quoted" ? "Change quotation" : "Respond"}
                </button>
              )}
            </div>
      </div>
    );
  }

  return (
    <div className="custom-studio-page">

      {/* PAGE HEADER */}

      <div className="custom-studio-header">
        <div>
          <span className="custom-studio-eyebrow">
            SELLER CONTROL PANEL
          </span>

          <h1>Custom Studio Management</h1>

          <p>
            Review customer print requests, send quotations and track production.
          </p>
        </div>

        <button className="custom-secondary-button" onClick={loadPage} disabled={busy}>
          <RefreshCw size={18} />
          Refresh
        </button>
      </div>

      <SellerNotice notice={notice} onClose={clearNotice} />

      {/* STATISTICS */}

      <div className="custom-stats-grid">

        <div className="custom-stat-card">
          <div className="custom-stat-icon purple">
            <ClipboardList />
          </div>
          <div>
            <span>Total Requests</span>
            <strong>{totalRequests}</strong>
          </div>
        </div>

        <div className="custom-stat-card">
          <div className="custom-stat-icon orange">
            <Clock />
          </div>
          <div>
            <span>Awaiting Review</span>
            <strong>{pendingRequests}</strong>
          </div>
        </div>

        <div className="custom-stat-card">
          <div className="custom-stat-icon blue">
            <Send />
          </div>
          <div>
            <span>Quotations Sent</span>
            <strong>{quotationRequests}</strong>
          </div>
        </div>

        <div className="custom-stat-card">
          <div className="custom-stat-icon green">
            <Printer />
          </div>
          <div>
            <span>Active Production</span>
            <strong>{activeRequests}</strong>
          </div>
        </div>

        <div className="custom-stat-card">
          <div className="custom-stat-icon completed">
            <CheckCircle />
          </div>
          <div>
            <span>Completed</span>
            <strong>{completedRequests}</strong>
          </div>
        </div>

      </div>

      {/* REQUEST MANAGEMENT */}

      <section className="custom-studio-panel">

        <div className="custom-panel-heading">
          <div>
            <h2>Custom Print Requests</h2>
            <p>
              Requests from the quotation, bulk order and customise pages.
            </p>
          </div>
        </div>

        {/* WHICH PAGE IT CAME FROM */}

        <div className="custom-source-tabs" role="group" aria-label="Show requests from">
          {[["All", "All requests"], ...Object.entries(REQUEST_SOURCES)].map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={sourceFilter === value}
              onClick={() => setSourceFilter(value)}
            >
              {label}
              <span>{value === "All" ? requests.length : requests.filter((item) => item.source === value).length}</span>
            </button>
          ))}
        </div>

        {/* TOOLBAR */}

        <div className="custom-toolbar">

          <div className="custom-search">
            <Search size={18} />
            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search request, customer or project..."
            />
          </div>

          <div className="custom-filter">
            <Filter size={16} />
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option value="All">All Statuses</option>
              {Object.entries(STATUS_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <span className="custom-result-count">
            {filteredRequests.length} {filteredRequests.length === 1 ? "request" : "requests"}
          </span>

        </div>

        {/* REQUEST TABLE */}

        <div className="custom-table-wrapper">

          <table className="custom-table">

            <thead>
              <tr>
                <th>Request ID</th>
                <th>Customer</th>
                <th>Project</th>
                <th>Material</th>
                <th>Uploaded File</th>
                <th>Request Date</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>

              {filteredRequests.map((request) => (
                <tr key={request.id} className="custom-row" onClick={() => openDetails(request)}>

                  <td>
                    <strong className="custom-request-id">
                      {request.number}
                    </strong>
                  </td>

                  <td>
                    <div className="custom-customer-cell">
                      <div className="custom-customer-avatar">
                        {request.customer.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <strong>{request.customer}</strong>
                        <small>{request.email || request.phone || "—"}</small>
                      </div>
                    </div>
                  </td>

                  <td>
                    <SourceBadge source={request.source} />
                    <strong>{request.project}</strong>
                    <small>{request.quantity} item(s)</small>
                  </td>

                  <td>
                    <span className="custom-material-badge">
                      {request.material}
                    </span>
                    {request.color && <small>{request.color}</small>}
                  </td>

                  <td>
                    <div className="custom-file-cell">
                      <FileBox size={19} />
                      <div>
                        <strong>{request.fileName || "No file"}</strong>
                        {request.fileType && (
                          <small>
                            {request.fileType}
                            {request.fileSize ? ` · ${formatFileSize(request.fileSize)}` : ""}
                          </small>
                        )}
                      </div>
                    </div>
                  </td>

                  <td>
                    {formatDate(request.submittedAt)}
                  </td>

                  <td>
                    <span className={`custom-status ${STATUS_CLASSES[request.status] || "pending"}`}>
                      {STATUS_LABELS[request.status] || request.status}
                    </span>
                  </td>

                  <td onClick={(event) => event.stopPropagation()}>
                    <div className="custom-action-buttons">
                      <button title="View details" onClick={() => openDetails(request)}>
                        <Eye size={16} />
                      </button>

                      {QUOTABLE.includes(request.status) && (
                        <button title="Respond with a quotation" onClick={() => openQuotation(request)}>
                          <Reply size={16} />
                        </button>
                      )}

                      {request.hasFile && (
                        <button title="Download file" onClick={() => downloadFile(request)} disabled={busy}>
                          <Download size={16} />
                        </button>
                      )}
                    </div>
                  </td>

                </tr>
              ))}

              {filteredRequests.length === 0 && (
                <tr>
                  <td colSpan="8" className="custom-empty">
                    {requests.length === 0
                      ? "No custom print requests yet. Requests appear here when customers submit them."
                      : "No custom print requests match your filters."}
                  </td>
                </tr>
              )}

            </tbody>
          </table>

        </div>

      </section>

    </div>
  );
}
