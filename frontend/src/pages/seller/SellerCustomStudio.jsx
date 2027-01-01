import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Search,
  Eye,
  FileText,
  X,
  Download,
  FileBox,
  User,
  IndianRupee,
  Clock,
  CheckCircle,
  Printer,
  Send,
  ClipboardList,
  Filter,
  MessageCircle,
  RefreshCw,
} from "lucide-react";

import "../../styles/seller/seller-custom-studio.css";
import {
  getCustomRequests,
  updateCustomRequest,
  getCustomRequestFileUrl,
  getCustomRequestInvoice,
} from "../../services/sellerService";
import { getApiErrorMessage } from "../../services/api";
import { downloadBillPdf } from "../../utils/billPdf";
import {
  formatDate,
  formatRupees,
  fromPaise,
  toPaise,
  toDateInput,
} from "../../utils/sellerFormat";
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
  quoted: "Waiting for customer",
  approved: "Approved",
  in_progress: "Approved",
  completed: "Approved",
  rejected: "Rejected",
  cancelled: "Cancelled",
};

const QUOTABLE = ["submitted", "under_review", "quoted"];
// The customer agreed to the price, so there is a bill.
const BILLED = ["approved", "in_progress", "completed"];

/* =========================================
   VIEW MODEL
========================================= */

// Bytes as "284 KB" / "1.4 MB"; text values (older requests) pass through.
const formatFileSize = (value) => {
  const bytes = Number(value);
  if (!Number.isFinite(bytes) || bytes <= 0) return value ? String(value) : "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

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
    service: request.services?.name || null,
    description: request.description || "",
    material: pick(requirements, "material") || "—",
    color: pick(requirements, "color", "colour"),
    quantity: pick(requirements, "quantity", "qty") || 1,
    infill: pick(requirements, "infill"),
    layer: pick(requirements, "layer", "layerHeight", "layer_height"),
    nozzle: pick(requirements, "nozzle"),
    customerNotes: pick(requirements, "notes"),
    requiredDate: pick(requirements, "requiredDate", "required_date", "deadline"),
    hasFile: Boolean(request.attachment_path),
    // Requests with several models list every file (with that part's settings).
    files: Array.isArray(requirements.files)
      ? requirements.files.map((file, index) => ({
          index,
          name: file.name || file.path?.split("/").pop() || `File ${index + 1}`,
          size: file.size || null,
          material: file.material || null,
          quantity: file.quantity || null,
        }))
      : [],
    fileName,
    fileType: extension,
    fileSize: pick(requirements, "fileSize", "file_size"),
    budgetPaise: request.estimated_budget_paise,
    quotedPaise: request.quoted_price_paise,
    printCostPaise: quotation.printCostPaise ?? null,
    materialCostPaise: quotation.materialCostPaise ?? null,
    deliveryChargePaise: quotation.deliveryChargePaise ?? null,
    validUntil: quotation.validUntil || null,
    status: request.status,
    sellerNotes: request.seller_notes || "",
    rejectionReason: request.rejection_reason || "",
    submittedAt: request.submitted_at || request.created_at,
    quotedAt: request.quoted_at,
    completedAt: request.completed_at,
    isBulk: requirements.service === "bulk-order",
    bulk: requirements.bulk || null,
  };
};

const whatsappLink = (phone) => {
  const digits = String(phone || "").replace(/\D/g, "");
  if (!digits) return null;
  return `https://wa.me/${digits.length === 10 ? `91${digits}` : digits}`;
};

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
  const [selectedId, setSelectedId] = useState(null);

  const [notesDraft, setNotesDraft] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");

  const [quotation, setQuotation] = useState(null);

  const selectedRequest = requests.find((item) => item.id === selectedId) || null;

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
        item.id === saved.id
          ? // The update response has no customer or service join; keep those.
            {
              ...toViewRequest({ ...saved, customer: { name: item.customer, email: item.email, phone: item.phone } }),
              service: item.service,
              project: saved.title || item.project,
            }
          : item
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

      return matchesSearch && matchesStatus;
    });
  }, [requests, search, statusFilter]);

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

  const openDetails = (request) => {
    setSelectedId(request.id);
    setNotesDraft(request.sellerNotes);
    setRejecting(false);
    setRejectionReason("");
  };

  const closeDetails = () => {
    setSelectedId(null);
    setRejecting(false);
  };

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

  const downloadBill = async (request) => {
    setBusy(true);
    try {
      await downloadBillPdf(await getCustomRequestInvoice(request.id));
    } catch (error) {
      showNotice(getApiErrorMessage(error, "Unable to download the bill."), "error");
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

  /* =========================================
     QUOTATION
  ========================================= */

  const openQuotation = (request) => {
    setQuotation({
      id: request.id,
      number: request.number,
      project: request.project,
      status: request.status,
      printCost: fromPaise(request.printCostPaise),
      materialCost: fromPaise(request.materialCostPaise),
      deliveryCharge: fromPaise(request.deliveryChargePaise),
      validUntil: toDateInput(request.validUntil),
    });
  };

  const quotationTotal = quotation
    ? (toPaise(quotation.printCost) || 0) +
      (toPaise(quotation.materialCost) || 0) +
      (toPaise(quotation.deliveryCharge) || 0)
    : 0;

  const saveQuotation = async (event) => {
    event.preventDefault();
    if (!quotation) return;

    const amounts = {
      printCostPaise: toPaise(quotation.printCost) || 0,
      materialCostPaise: toPaise(quotation.materialCost) || 0,
      deliveryChargePaise: toPaise(quotation.deliveryCharge) || 0,
    };

    if (Object.values(amounts).some((value) => value < 0)) {
      showNotice("Amounts cannot be negative.", "error");
      return;
    }

    if (amounts.printCostPaise + amounts.materialCostPaise + amounts.deliveryChargePaise <= 0) {
      showNotice("Enter the quotation amounts.", "error");
      return;
    }

    const changes = {
      quotation: {
        ...amounts,
        validUntil: quotation.validUntil
          ? new Date(`${quotation.validUntil}T23:59:59`).toISOString()
          : null,
      },
    };
    if (quotation.status !== "quoted") changes.status = "quoted";

    const saved = await saveChanges(quotation.id, changes, "Quotation saved. Share it with the customer.");
    if (saved) setQuotation(null);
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
  const contactLink = selectedRequest ? whatsappLink(selectedRequest.phone) : null;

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
              Requests submitted by customers from the Custom Studio page.
            </p>
          </div>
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
                <th>Uploaded Model</th>
                <th>Request Date</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>

              {filteredRequests.map((request) => (
                <tr key={request.id}>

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
                    <strong>
                      {request.isBulk && <span className="custom-bulk-badge">BULK</span>}
                      {request.project}
                    </strong>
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

                  <td>
                    <div className="custom-action-buttons">
                      <button title="View details" onClick={() => openDetails(request)}>
                        <Eye size={16} />
                      </button>

                      {QUOTABLE.includes(request.status) && (
                        <button title="Prepare quotation" onClick={() => openQuotation(request)}>
                          <IndianRupee size={16} />
                        </button>
                      )}

                      {request.hasFile && (
                        <button title="Download model" onClick={() => downloadFile(request)} disabled={busy}>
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

      {/* REQUEST DETAILS MODAL */}

      {selectedRequest && (
        <div className="custom-modal-overlay" onClick={closeDetails}>
          <div
            className="custom-modal custom-details-modal"
            onClick={(event) => event.stopPropagation()}
          >

            <div className="custom-modal-heading">
              <div>
                <span className="custom-modal-eyebrow">
                  REQUEST DETAILS
                </span>
                <h2>{selectedRequest.project}</h2>
                <p>{selectedRequest.number}</p>
              </div>

              <button onClick={closeDetails} className="custom-modal-close">
                <X />
              </button>
            </div>

            <div className="custom-details-content">

              {/* CUSTOMER DETAILS */}

              <div className="custom-detail-section">
                <h3>
                  <User size={17} />
                  Customer Information
                </h3>

                <div className="custom-detail-grid">
                  <div>
                    <span>Customer Name</span>
                    <strong>{selectedRequest.customer}</strong>
                  </div>
                  <div>
                    <span>Email Address</span>
                    <strong>
                      {selectedRequest.email ? (
                        <a href={`mailto:${selectedRequest.email}`}>{selectedRequest.email}</a>
                      ) : "—"}
                    </strong>
                  </div>
                  <div>
                    <span>Phone Number</span>
                    <strong>{selectedRequest.phone || "—"}</strong>
                  </div>
                  <div>
                    <span>Request Date</span>
                    <strong>{formatDate(selectedRequest.submittedAt, true)}</strong>
                  </div>
                  <div>
                    <span>Required Date</span>
                    <strong>
                      {selectedRequest.requiredDate ? formatDate(selectedRequest.requiredDate) : "Not specified"}
                    </strong>
                  </div>
                  <div>
                    <span>Current Status</span>
                    <strong>
                      <span className={`custom-status ${STATUS_CLASSES[selectedRequest.status] || "pending"}`}>
                        {STATUS_LABELS[selectedRequest.status] || selectedRequest.status}
                      </span>
                    </strong>
                  </div>
                </div>

                {contactLink && (
                  <a className="custom-contact-link" href={contactLink} target="_blank" rel="noreferrer">
                    <MessageCircle size={15} />
                    Message on WhatsApp
                  </a>
                )}
              </div>

              {/* MODEL DETAILS */}

              <div className="custom-detail-section">
                <h3>
                  <FileBox size={17} />
                  3D Model Information
                </h3>

                <div className="custom-model-card">
                  <div className="custom-model-icon">
                    <FileBox size={27} />
                  </div>

                  <div className="custom-model-info">
                    <strong>{selectedRequest.fileName || "No model uploaded"}</strong>
                    <span>
                      {selectedRequest.fileType || "N/A"}
                      {selectedRequest.fileSize ? ` · ${formatFileSize(selectedRequest.fileSize)}` : ""}
                    </span>
                  </div>

                  {selectedRequest.hasFile ? (
                    <button
                      className="custom-secondary-button"
                      onClick={() => downloadFile(selectedRequest)}
                      disabled={busy}
                    >
                      <Download size={15} />
                      Download
                    </button>
                  ) : (
                    <span className="custom-model-label">3D MODEL</span>
                  )}
                </div>

                {selectedRequest.files.length > 1 && (
                  <ul className="custom-file-list" aria-label="Uploaded models">
                    {selectedRequest.files.map((file) => (
                      <li key={file.index}>
                        <div>
                          <strong>{file.name}</strong>
                          <span>
                            {[
                              file.size ? formatFileSize(file.size) : null,
                              file.material,
                              file.quantity ? `Qty ${file.quantity}` : null,
                            ].filter(Boolean).join(" · ") || "—"}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="custom-secondary-button"
                          onClick={() => downloadFile(selectedRequest, file.index)}
                          disabled={busy}
                          aria-label={`Download ${file.name}`}
                        >
                          <Download size={15} />
                          Download
                        </button>
                      </li>
                    ))}
                  </ul>
                )}

                <p className="custom-description">
                  {selectedRequest.description || "No description provided."}
                </p>

                {selectedRequest.isBulk && selectedRequest.bulk && (
                  <div className="custom-detail-grid custom-bulk-details">
                    {selectedRequest.bulk.productName && (
                      <div>
                        <span>Product</span>
                        <strong>
                          {selectedRequest.bulk.productId ? (
                            <a href={`/product/${selectedRequest.bulk.productId}`} target="_blank" rel="noreferrer">
                              {selectedRequest.bulk.productName}
                            </a>
                          ) : (
                            selectedRequest.bulk.productName
                          )}
                        </strong>
                      </div>
                    )}
                    {selectedRequest.bulk.companyName && (
                      <div>
                        <span>Company</span>
                        <strong>{selectedRequest.bulk.companyName}</strong>
                      </div>
                    )}
                    {selectedRequest.bulk.gstin && (
                      <div>
                        <span>GSTIN</span>
                        <strong>{selectedRequest.bulk.gstin}</strong>
                      </div>
                    )}
                    {selectedRequest.bulk.phone && (
                      <div>
                        <span>Phone</span>
                        <strong>
                          <a href={`tel:${selectedRequest.bulk.phone}`}>{selectedRequest.bulk.phone}</a>
                        </strong>
                      </div>
                    )}
                    {selectedRequest.bulk.deliveryCity && (
                      <div>
                        <span>Deliver To</span>
                        <strong>{selectedRequest.bulk.deliveryCity}</strong>
                      </div>
                    )}
                  </div>
                )}

                <div className="custom-detail-grid">
                  <div>
                    <span>Material</span>
                    <strong>{selectedRequest.material}</strong>
                  </div>
                  <div>
                    <span>Color</span>
                    <strong>{selectedRequest.color || "Not specified"}</strong>
                  </div>
                  <div>
                    <span>Quantity</span>
                    <strong>{selectedRequest.quantity}</strong>
                  </div>
                  {selectedRequest.infill && (
                    <div>
                      <span>Infill</span>
                      <strong>{selectedRequest.infill}</strong>
                    </div>
                  )}
                  {selectedRequest.layer && (
                    <div>
                      <span>Layer Height</span>
                      <strong>{selectedRequest.layer}</strong>
                    </div>
                  )}
                  {selectedRequest.nozzle && (
                    <div>
                      <span>Nozzle</span>
                      <strong>{selectedRequest.nozzle}</strong>
                    </div>
                  )}
                  {selectedRequest.budgetPaise ? (
                    <div>
                      <span>Customer Budget</span>
                      <strong>{formatRupees(selectedRequest.budgetPaise)}</strong>
                    </div>
                  ) : null}
                </div>

                {selectedRequest.customerNotes && (
                  <p className="custom-description">
                    <strong>Customer notes: </strong>
                    {selectedRequest.customerNotes}
                  </p>
                )}
              </div>

              {/* QUOTATION */}

              <div className="custom-detail-section">
                <h3>
                  <IndianRupee size={17} />
                  Quotation Summary
                </h3>

                {selectedRequest.quotedPaise ? (
                  <div className="custom-price-list">
                    <div>
                      <span>Printing Cost</span>
                      <strong>{formatRupees(selectedRequest.printCostPaise)}</strong>
                    </div>
                    <div>
                      <span>Material Cost</span>
                      <strong>{formatRupees(selectedRequest.materialCostPaise)}</strong>
                    </div>
                    <div>
                      <span>Delivery Charge</span>
                      <strong>{formatRupees(selectedRequest.deliveryChargePaise)}</strong>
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

                {selectedRequest.status === "quoted" && (
                  <p className="seller-inline-note">
                    Customers cannot approve quotations online yet. Once they confirm by phone,
                    WhatsApp or email, use "Customer Approved" below.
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

                {nextStatuses.length > 0 ? (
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

            <div className="custom-modal-actions">
              <button className="custom-secondary-button" onClick={closeDetails}>
                Close
              </button>

              {BILLED.includes(selectedRequest.status) && selectedRequest.quotedPaise > 0 && (
                <button
                  className="custom-primary-button"
                  onClick={() => downloadBill(selectedRequest)}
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
                  <IndianRupee size={16} />
                  {selectedRequest.quotedPaise ? "Revise Quotation" : "Prepare Quotation"}
                </button>
              )}
            </div>

          </div>
        </div>
      )}

      {/* QUOTATION MODAL */}

      {quotation && (
        <div className="custom-modal-overlay" onClick={() => setQuotation(null)}>
          <form
            className="custom-modal custom-quotation-modal"
            onClick={(event) => event.stopPropagation()}
            onSubmit={saveQuotation}
          >

            <div className="custom-modal-heading">
              <div>
                <span className="custom-modal-eyebrow">
                  PRICE ESTIMATION
                </span>
                <h2>Prepare Quotation</h2>
                <p>
                  {quotation.project} · {quotation.number}
                </p>
              </div>

              <button
                type="button"
                className="custom-modal-close"
                onClick={() => setQuotation(null)}
              >
                <X />
              </button>
            </div>

            <div className="custom-form-grid">
              <label>
                Printing Cost (₹)
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={quotation.printCost}
                  onChange={(event) => setQuotation({ ...quotation, printCost: event.target.value })}
                />
              </label>

              <label>
                Material Cost (₹)
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={quotation.materialCost}
                  onChange={(event) => setQuotation({ ...quotation, materialCost: event.target.value })}
                />
              </label>

              <label>
                Delivery Charge (₹)
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={quotation.deliveryCharge}
                  onChange={(event) => setQuotation({ ...quotation, deliveryCharge: event.target.value })}
                />
              </label>

              <label>
                Valid Until
                <input
                  type="date"
                  min={toDateInput(new Date())}
                  value={quotation.validUntil}
                  onChange={(event) => setQuotation({ ...quotation, validUntil: event.target.value })}
                />
              </label>
            </div>

            <div className="custom-quotation-total">
              <span>Total Quotation</span>
              <strong>{formatRupees(quotationTotal, { decimals: true })}</strong>
            </div>

            <div className="custom-modal-actions">
              <button
                type="button"
                className="custom-secondary-button"
                onClick={() => setQuotation(null)}
              >
                Cancel
              </button>

              <button type="submit" className="custom-primary-button" disabled={busy}>
                <Send size={17} />
                Save Quotation
              </button>
            </div>

          </form>
        </div>
      )}

    </div>
  );
}
