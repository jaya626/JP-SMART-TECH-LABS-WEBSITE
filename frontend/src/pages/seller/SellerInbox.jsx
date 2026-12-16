import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Search,
  Mail,
  Phone,
  CalendarDays,
  Eye,
  X,
  Send,
  MessageSquare,
  Inbox,
  CheckCircle2,
  Clock3,
  Archive,
  Filter,
  Ban,
  Loader2,
} from "lucide-react";

import "../../styles/seller/seller-inbox.css";
import { getInboxMessages, updateInboxMessage } from "../../services/sellerService";
import { getApiErrorMessage } from "../../services/api";
import { formatDate as formatDateTime } from "../../utils/sellerFormat";
import { SellerError, SellerLoading, SellerNotice } from "../../components/seller/SellerState";

const STATUS_LABELS = {
  new: "New",
  in_progress: "In Progress",
  responded: "Responded",
  closed: "Closed",
  spam: "Spam",
};

const STATUS_VALUES = Object.fromEntries(
  Object.entries(STATUS_LABELS).map(([value, label]) => [label, value])
);

// Where the enquiry came from. Quote and bulk requests are filed here by
// the backend; before migration 038 only their subject says so.
const SOURCE_LABELS = { contact: "Contact form", quote: "Quote request", bulk: "Bulk order" };

const sourceOf = (message) => {
  if (SOURCE_LABELS[message.source]) return message.source;
  const subject = String(message.subject || "");
  if (subject.startsWith("Bulk order:")) return "bulk";
  if (subject.startsWith("Quote request:")) return "quote";
  return "contact";
};

const toViewEnquiry = (message) => ({
  id: message.id,
  ref: `ENQ-${message.id.slice(0, 8).toUpperCase()}`,
  name: message.name,
  email: message.email,
  phone: message.phone || "",
  subject: message.subject,
  message: message.message,
  date: message.created_at,
  status: STATUS_LABELS[message.status] || "New",
  notes: message.admin_notes || "",
  respondedAt: message.responded_at,
  source: sourceOf(message),
});

// WhatsApp link for an Indian mobile number, if the customer left one.
const whatsappLink = (phone) => {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.length < 10) return "";
  const number = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${number}`;
};

function SellerInbox() {
  const [enquiries, setEnquiries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [selectedEnquiry, setSelectedEnquiry] = useState(null);
  const [showSpamConfirm, setShowSpamConfirm] = useState(null);
  const [notesDraft, setNotesDraft] = useState("");
  const [savingId, setSavingId] = useState(null);

  const closeNotice = useCallback(() => setNotice(null), []);

  const loadPage = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const list = await getInboxMessages();
      setEnquiries((list || []).map(toViewEnquiry));
    } catch (error) {
      setLoadError(getApiErrorMessage(error, "Unable to load enquiries."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPage();
  }, [loadPage]);

  const stats = useMemo(
    () => ({
      total: enquiries.filter((item) => item.status !== "Spam").length,
      new: enquiries.filter((item) => item.status === "New").length,
      responded: enquiries.filter((item) => item.status === "Responded").length,
      closed: enquiries.filter((item) => item.status === "Closed").length,
    }),
    [enquiries]
  );

  const filteredEnquiries = useMemo(() => {
    const search = searchTerm.trim().toLowerCase();

    return enquiries.filter((item) => {
      const matchesSearch =
        !search ||
        item.name.toLowerCase().includes(search) ||
        item.email.toLowerCase().includes(search) ||
        item.subject.toLowerCase().includes(search) ||
        item.ref.toLowerCase().includes(search);

      const matchesStatus =
        statusFilter === "All"
          ? item.status !== "Spam"
          : item.status === statusFilter;

      const matchesSource = sourceFilter === "all" || item.source === sourceFilter;

      return matchesSearch && matchesStatus && matchesSource;
    });
  }, [enquiries, searchTerm, statusFilter, sourceFilter]);

  const applySaved = (saved) => {
    const view = toViewEnquiry(saved);
    setEnquiries((current) => current.map((item) => (item.id === view.id ? view : item)));
    setSelectedEnquiry((current) => (current?.id === view.id ? view : current));
    return view;
  };

  const updateStatus = async (id, statusLabel) => {
    setSavingId(id);
    try {
      applySaved(await updateInboxMessage(id, { status: STATUS_VALUES[statusLabel] }));
      setNotice({ type: "success", text: `Enquiry marked as ${statusLabel.toLowerCase()}.` });
    } catch (error) {
      setNotice({ type: "error", text: getApiErrorMessage(error, "Unable to update the enquiry.") });
    } finally {
      setSavingId(null);
    }
  };

  const saveNotes = async () => {
    const id = selectedEnquiry.id;
    setSavingId(id);
    try {
      applySaved(await updateInboxMessage(id, { adminNotes: notesDraft.trim() }));
      setNotice({ type: "success", text: "Notes saved." });
    } catch (error) {
      setNotice({ type: "error", text: getApiErrorMessage(error, "Unable to save the notes.") });
    } finally {
      setSavingId(null);
    }
  };

  const openEnquiry = (item) => {
    setSelectedEnquiry(item);
    setNotesDraft(item.notes);
    // Opening a new enquiry moves it to "In Progress".
    if (item.status === "New") {
      updateInboxMessage(item.id, { status: "in_progress" })
        .then(applySaved)
        .catch(() => {});
    }
  };

  const markSpam = async () => {
    const id = showSpamConfirm;
    setShowSpamConfirm(null);
    await updateStatus(id, "Spam");
    if (selectedEnquiry?.id === id) setSelectedEnquiry(null);
  };

  const formatDate = (date) => formatDateTime(date, true);

  if (loading) {
    return (
      <div className="seller-inbox-page">
        <SellerLoading label="Loading enquiries..." />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="seller-inbox-page">
        <SellerError message={loadError} onRetry={loadPage} />
      </div>
    );
  }

  return (
    <div className="seller-inbox-page">
      <SellerNotice notice={notice} onClose={closeNotice} />

      {/* PAGE HEADER */}
      <div className="seller-inbox-header">
        <div>
          <span className="seller-inbox-eyebrow">COMMUNICATION CENTRE</span>
          <h1>Customer Enquiries</h1>
          <p>
            Messages from the Contact Us form, plus every custom print quote
            and bulk order request.
          </p>
        </div>
      </div>

      {/* STATISTICS */}
      <div className="inbox-stats-grid">
        <div className="inbox-stat-card">
          <div className="inbox-stat-icon purple">
            <Inbox size={21} />
          </div>
          <div>
            <span>Total Enquiries</span>
            <h2>{stats.total}</h2>
          </div>
        </div>

        <div className="inbox-stat-card">
          <div className="inbox-stat-icon orange">
            <MessageSquare size={21} />
          </div>
          <div>
            <span>New Enquiries</span>
            <h2>{stats.new}</h2>
          </div>
        </div>

        <div className="inbox-stat-card">
          <div className="inbox-stat-icon green">
            <CheckCircle2 size={21} />
          </div>
          <div>
            <span>Responded</span>
            <h2>{stats.responded}</h2>
          </div>
        </div>

        <div className="inbox-stat-card">
          <div className="inbox-stat-icon grey">
            <Archive size={21} />
          </div>
          <div>
            <span>Closed</span>
            <h2>{stats.closed}</h2>
          </div>
        </div>
      </div>

      {/* ENQUIRY CONTENT */}
      <div className="inbox-content-card">
        <div className="inbox-content-heading">
          <div>
            <h2>All Enquiries</h2>
            <p>View and manage customer messages</p>
          </div>

          <div className="inbox-total-label">
            {filteredEnquiries.length} Enquiries
          </div>
        </div>

        {/* TOOLBAR */}
        <div className="inbox-toolbar">
          <div className="inbox-search">
            <Search size={18} />
            <input
              type="text"
              placeholder="Search name, email, subject or ID..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          <div className="inbox-filter">
            <Inbox size={17} />
            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              aria-label="Filter by type"
            >
              <option value="all">All types</option>
              {Object.entries(SOURCE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>

          <div className="inbox-filter">
            <Filter size={17} />
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="All">All (except spam)</option>
              {Object.values(STATUS_LABELS).map((label) => (
                <option key={label} value={label}>{label}</option>
              ))}
            </select>
          </div>
        </div>

        {/* ENQUIRY TABLE */}
        <div className="inbox-table-wrapper">
          <table className="inbox-table">
            <thead>
              <tr>
                <th>Customer</th>
                <th>Subject</th>
                <th>Received Date</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>

            <tbody>
              {filteredEnquiries.map((item) => (
                <tr key={item.id} className={savingId === item.id ? "seller-busy" : ""}>
                  <td>
                    <div className="inbox-customer-cell">
                      <div className="inbox-avatar">
                        {item.name.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <strong>{item.name}</strong>
                        <span>{item.email}</span>
                        <small>{item.ref}</small>
                      </div>
                    </div>
                  </td>

                  <td>
                    <span className={`inbox-source ${item.source}`}>{SOURCE_LABELS[item.source]}</span>
                    <span className="inbox-subject">{item.subject}</span>
                  </td>

                  <td>
                    <span className="inbox-date">
                      <CalendarDays size={14} />
                      {formatDate(item.date)}
                    </span>
                  </td>

                  <td>
                    <span
                      className={`inbox-status ${item.status.toLowerCase().replace(" ", "-")}`}
                    >
                      {item.status === "New" && <Clock3 size={13} />}
                      {item.status === "In Progress" && <MessageSquare size={13} />}
                      {item.status === "Spam" && <Ban size={13} />}
                      {item.status === "Responded" && (
                        <CheckCircle2 size={13} />
                      )}
                      {item.status === "Closed" && <Archive size={13} />}
                      {item.status}
                    </span>
                  </td>

                  <td>
                    <div className="inbox-action-buttons">
                      <button
                        className="inbox-view-btn"
                        title="View enquiry"
                        onClick={() => openEnquiry(item)}
                      >
                        <Eye size={17} />
                      </button>

                      {item.status !== "Spam" && (
                        <button
                          className="inbox-delete-btn"
                          title="Mark as spam"
                          onClick={() => setShowSpamConfirm(item.id)}
                        >
                          <Ban size={17} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}

              {filteredEnquiries.length === 0 && (
                <tr>
                  <td colSpan="5">
                    <div className="inbox-empty-state">
                      <Inbox size={35} />
                      <h3>No enquiries found</h3>
                      <p>
                        {enquiries.length
                          ? "Try changing your search or status filter."
                          : "Contact form messages, quote requests and bulk order enquiries will appear here."}
                      </p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ENQUIRY DETAILS MODAL */}
      {selectedEnquiry && (
        <div
          className="inbox-modal-overlay"
          onClick={() => setSelectedEnquiry(null)}
        >
          <div
            className="inbox-details-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="inbox-modal-header">
              <div>
                <span>ENQUIRY DETAILS</span>
                <h2>{selectedEnquiry.name}</h2>
                <small>{selectedEnquiry.ref}</small>
              </div>

              <button
                className="inbox-modal-close"
                onClick={() => setSelectedEnquiry(null)}
              >
                <X size={21} />
              </button>
            </div>

            <div className="inbox-modal-body">
              <div className="inbox-detail-grid">
                <div className="inbox-detail-item">
                  <span><Mail size={15} /> EMAIL ADDRESS</span>
                  <strong>{selectedEnquiry.email}</strong>
                </div>

                <div className="inbox-detail-item">
                  <span><Phone size={15} /> PHONE NUMBER</span>
                  <strong>
                    {selectedEnquiry.phone || "Not provided"}
                  </strong>
                </div>

                <div className="inbox-detail-item">
                  <span><CalendarDays size={15} /> RECEIVED DATE</span>
                  <strong>{formatDate(selectedEnquiry.date)}</strong>
                </div>

                <div className="inbox-detail-item">
                  <span><MessageSquare size={15} /> SUBJECT</span>
                  <strong>{selectedEnquiry.subject}</strong>
                </div>
              </div>

              <div className="inbox-message-box">
                <span>CUSTOMER MESSAGE</span>
                <p>{selectedEnquiry.message}</p>
                {selectedEnquiry.source !== "contact" && (
                  <Link to="/seller/custom-studio" className="inbox-studio-link">
                    Open in Custom Studio to send the quotation
                  </Link>
                )}
              </div>

              <div className="inbox-status-control">
                <label htmlFor="enquiry-status">Enquiry Status</label>
                <select
                  id="enquiry-status"
                  value={selectedEnquiry.status}
                  disabled={savingId === selectedEnquiry.id}
                  onChange={(e) =>
                    updateStatus(selectedEnquiry.id, e.target.value)
                  }
                >
                  {Object.values(STATUS_LABELS).map((label) => (
                    <option key={label} value={label}>{label}</option>
                  ))}
                </select>
              </div>

              <div className="inbox-notes-box">
                <label htmlFor="enquiry-notes">Internal Notes (not sent to the customer)</label>
                <textarea
                  id="enquiry-notes"
                  rows={3}
                  maxLength={2000}
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  placeholder="e.g. Called the customer, sent a quote on WhatsApp"
                />
                <button
                  type="button"
                  onClick={saveNotes}
                  disabled={savingId === selectedEnquiry.id || notesDraft.trim() === selectedEnquiry.notes}
                >
                  {savingId === selectedEnquiry.id ? <Loader2 size={14} className="seller-spin" /> : "Save Notes"}
                </button>
              </div>
            </div>

            <div className="inbox-modal-footer">
              <button
                className="inbox-close-action"
                onClick={() => setSelectedEnquiry(null)}
              >
                Close
              </button>

              {whatsappLink(selectedEnquiry.phone) && (
                <a
                  className="inbox-close-action"
                  href={whatsappLink(selectedEnquiry.phone)}
                  target="_blank"
                  rel="noreferrer"
                >
                  <Phone size={16} />
                  WhatsApp
                </a>
              )}

              <a
                className="inbox-reply-action"
                onClick={() => {
                  if (selectedEnquiry.status !== "Responded" && selectedEnquiry.status !== "Closed") {
                    updateStatus(selectedEnquiry.id, "Responded");
                  }
                }}
                href={`mailto:${selectedEnquiry.email}?subject=${encodeURIComponent(
                  `Re: ${selectedEnquiry.subject}`
                )}`}
              >
                <Send size={16} />
                Reply via Email
              </a>
            </div>
          </div>
        </div>
      )}

      {/* SPAM CONFIRMATION */}
      {showSpamConfirm && (
        <div className="inbox-modal-overlay">
          <div className="inbox-delete-modal">
            <div className="inbox-delete-icon">
              <Ban size={25} />
            </div>

            <h3>Mark this enquiry as spam?</h3>
            <p>
              It will be hidden from the inbox. You can still find it with the
              Spam filter.
            </p>

            <div className="inbox-delete-actions">
              <button
                onClick={() => setShowSpamConfirm(null)}
                className="inbox-cancel-delete"
              >
                Cancel
              </button>

              <button
                onClick={markSpam}
                className="inbox-confirm-delete"
              >
                Mark as Spam
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default SellerInbox;
