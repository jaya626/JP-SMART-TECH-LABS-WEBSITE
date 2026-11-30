
import { useMemo, useState } from "react";
import {
  Search,
  Mail,
  Phone,
  CalendarDays,
  Eye,
  Trash2,
  X,
  Send,
  MessageSquare,
  Inbox,
  CheckCircle2,
  Clock3,
  Archive,
  Filter,
} from "lucide-react";

import "../../styles/seller/seller-inbox.css";

const initialEnquiries = [
  {
    id: "ENQ-001",
    name: "Arun Kumar",
    email: "arun.kumar@gmail.com",
    phone: "+91 9876543210",
    subject: "3D Model Printing",
    message:
      "Hello, I need a 3D printed model for my engineering project. I have an STL file ready. Please let me know the pricing and delivery time.",
    date: "2026-11-29",
    status: "New",
  },
  {
    id: "ENQ-002",
    name: "Priya Sharma",
    email: "priya.sharma@gmail.com",
    phone: "+91 9876543211",
    subject: "Engineering Prototyping",
    message:
      "We are looking for a prototyping partner for a small mechanical component. Can you share your available services and pricing?",
    date: "2026-11-28",
    status: "Responded",
  },
  {
    id: "ENQ-003",
    name: "Rahul M",
    email: "rahul.m@gmail.com",
    phone: "+91 9876543212",
    subject: "3D Printed Products",
    message:
      "I would like to know more about your customized 3D printed products. Do you accept custom orders?",
    date: "2026-11-27",
    status: "New",
  },
  {
    id: "ENQ-004",
    name: "Sneha R",
    email: "sneha.r@gmail.com",
    phone: "+91 9876543213",
    subject: "3D Filament & Materials",
    message:
      "I am interested in purchasing PLA and PETG filament. Please share the available colours and prices.",
    date: "2026-11-26",
    status: "Closed",
  },
  {
    id: "ENQ-005",
    name: "Vikram S",
    email: "vikram.s@gmail.com",
    phone: "+91 9876543214",
    subject: "General Enquiry",
    message:
      "I would like to understand more about JP SMART TECH LABS and the services you provide.",
    date: "2026-11-25",
    status: "Responded",
  },
  {
    id: "ENQ-006",
    name: "Karthik P",
    email: "karthik.p@gmail.com",
    phone: "+91 9876543215",
    subject: "3D Model Printing",
    message:
      "Can you print a model using flexible TPU material? Please let me know the minimum order quantity.",
    date: "2026-11-24",
    status: "New",
  },
];

function SellerInbox() {
  const [enquiries, setEnquiries] = useState(initialEnquiries);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [selectedEnquiry, setSelectedEnquiry] = useState(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(null);

  const stats = useMemo(
    () => ({
      total: enquiries.length,
      new: enquiries.filter((item) => item.status === "New").length,
      responded: enquiries.filter((item) => item.status === "Responded").length,
      closed: enquiries.filter((item) => item.status === "Closed").length,
    }),
    [enquiries]
  );

  const filteredEnquiries = useMemo(() => {
    return enquiries.filter((item) => {
      const search = searchTerm.toLowerCase();

      const matchesSearch =
        item.name.toLowerCase().includes(search) ||
        item.email.toLowerCase().includes(search) ||
        item.subject.toLowerCase().includes(search) ||
        item.id.toLowerCase().includes(search);

      const matchesStatus =
        statusFilter === "All" || item.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [enquiries, searchTerm, statusFilter]);

  const updateStatus = (id, status) => {
    setEnquiries((current) =>
      current.map((item) =>
        item.id === id ? { ...item, status } : item
      )
    );

    setSelectedEnquiry((current) =>
      current?.id === id ? { ...current, status } : current
    );
  };

  const deleteEnquiry = () => {
    setEnquiries((current) =>
      current.filter((item) => item.id !== showDeleteConfirm)
    );

    if (selectedEnquiry?.id === showDeleteConfirm) {
      setSelectedEnquiry(null);
    }

    setShowDeleteConfirm(null);
  };

  const formatDate = (date) => {
    return new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  return (
    <div className="seller-inbox-page">
      {/* PAGE HEADER */}
      <div className="seller-inbox-header">
        <div>
          <span className="seller-inbox-eyebrow">COMMUNICATION CENTRE</span>
          <h1>Customer Enquiries</h1>
          <p>
            Manage and respond to messages submitted through your Contact Us
            form.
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
            <Filter size={17} />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="All">All Status</option>
              <option value="New">New</option>
              <option value="Responded">Responded</option>
              <option value="Closed">Closed</option>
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
                <tr key={item.id}>
                  <td>
                    <div className="inbox-customer-cell">
                      <div className="inbox-avatar">
                        {item.name.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <strong>{item.name}</strong>
                        <span>{item.email}</span>
                        <small>{item.id}</small>
                      </div>
                    </div>
                  </td>

                  <td>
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
                      className={`inbox-status ${item.status.toLowerCase()}`}
                    >
                      {item.status === "New" && <Clock3 size={13} />}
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
                        onClick={() => setSelectedEnquiry(item)}
                      >
                        <Eye size={17} />
                      </button>

                      <button
                        className="inbox-delete-btn"
                        title="Delete enquiry"
                        onClick={() => setShowDeleteConfirm(item.id)}
                      >
                        <Trash2 size={17} />
                      </button>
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
                      <p>Try changing your search or status filter.</p>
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
                <small>{selectedEnquiry.id}</small>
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
              </div>

              <div className="inbox-status-control">
                <label htmlFor="enquiry-status">Enquiry Status</label>
                <select
                  id="enquiry-status"
                  value={selectedEnquiry.status}
                  onChange={(e) =>
                    updateStatus(selectedEnquiry.id, e.target.value)
                  }
                >
                  <option value="New">New</option>
                  <option value="Responded">Responded</option>
                  <option value="Closed">Closed</option>
                </select>
              </div>
            </div>

            <div className="inbox-modal-footer">
              <button
                className="inbox-close-action"
                onClick={() => setSelectedEnquiry(null)}
              >
                Close
              </button>

              <a
                className="inbox-reply-action"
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

      {/* DELETE CONFIRMATION */}
      {showDeleteConfirm && (
        <div className="inbox-modal-overlay">
          <div className="inbox-delete-modal">
            <div className="inbox-delete-icon">
              <Trash2 size={25} />
            </div>

            <h3>Delete this enquiry?</h3>
            <p>
              This enquiry will be removed from the current frontend list.
            </p>

            <div className="inbox-delete-actions">
              <button
                onClick={() => setShowDeleteConfirm(null)}
                className="inbox-cancel-delete"
              >
                Cancel
              </button>

              <button
                onClick={deleteEnquiry}
                className="inbox-confirm-delete"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default SellerInbox;
