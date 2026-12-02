
import { useMemo, useState } from "react";
import {
  Search,
  Plus,
  Eye,
  Pencil,
  Trash2,
  X,
  Upload,
  Download,
  FileBox,
  User,
  Mail,
  Phone,
  CalendarDays,
  IndianRupee,
  Clock,
  CheckCircle,
  AlertCircle,
  Package,
  Printer,
  Send,
  ClipboardList,
  Filter,
} from "lucide-react";

import "../../styles/seller/seller-custom-studio.css";

/* =========================================
   SAMPLE CUSTOM STUDIO REQUESTS
========================================= */

const initialRequests = [
  {
    id: "CS-1001",
    customer: "Arun Kumar",
    email: "arun@example.com",
    phone: "+91 9876543210",
    project: "Custom Drone Frame",
    material: "PLA",
    color: "Black",
    quantity: 2,
    fileName: "drone_frame.stl",
    fileType: "STL",
    fileSize: "8.4 MB",
    description: "Lightweight custom drone frame with reinforced arms.",
    requestDate: "2026-11-27",
    requiredDate: "2026-12-08",
    status: "Pending Review",
    approval: "Not Sent",
    printCost: 1200,
    materialCost: 500,
    deliveryCharge: 100,
    notes: "",
  },
  {
    id: "CS-1002",
    customer: "Priya Sharma",
    email: "priya@example.com",
    phone: "+91 9876501234",
    project: "Decorative Desk Model",
    material: "PLA",
    color: "White",
    quantity: 1,
    fileName: "desk_model.obj",
    fileType: "OBJ",
    fileSize: "5.2 MB",
    description: "A decorative miniature model for a work desk.",
    requestDate: "2026-11-26",
    requiredDate: "2026-12-10",
    status: "Quotation Sent",
    approval: "Waiting",
    printCost: 900,
    materialCost: 350,
    deliveryCharge: 80,
    notes: "Quotation sent to customer.",
  },
  {
    id: "CS-1003",
    customer: "Rahul Raj",
    email: "rahul@example.com",
    phone: "+91 9123456780",
    project: "Mechanical Gear Component",
    material: "PETG",
    color: "Black",
    quantity: 5,
    fileName: "gear_component.stl",
    fileType: "STL",
    fileSize: "12.1 MB",
    description: "Functional gear component for a prototype.",
    requestDate: "2026-11-24",
    requiredDate: "2026-12-12",
    status: "Approved",
    approval: "Approved",
    printCost: 1800,
    materialCost: 700,
    deliveryCharge: 120,
    notes: "Customer approved quotation.",
  },
  {
    id: "CS-1004",
    customer: "Karthik S",
    email: "karthik@example.com",
    phone: "+91 9988776655",
    project: "Flexible Phone Stand",
    material: "TPU",
    color: "Blue",
    quantity: 3,
    fileName: "phone_stand.stl",
    fileType: "STL",
    fileSize: "3.8 MB",
    description: "Flexible phone stand with adjustable support.",
    requestDate: "2026-11-22",
    requiredDate: "2026-12-05",
    status: "Printing",
    approval: "Approved",
    printCost: 1500,
    materialCost: 600,
    deliveryCharge: 100,
    notes: "Printing in progress.",
  },
  {
    id: "CS-1005",
    customer: "Sneha M",
    email: "sneha@example.com",
    phone: "+91 9000012345",
    project: "Custom Keychain Set",
    material: "PLA",
    color: "Orange",
    quantity: 10,
    fileName: "keychain_set.stl",
    fileType: "STL",
    fileSize: "2.5 MB",
    description: "Personalized keychains for an event.",
    requestDate: "2026-11-20",
    requiredDate: "2026-12-02",
    status: "Completed",
    approval: "Approved",
    printCost: 600,
    materialCost: 250,
    deliveryCharge: 70,
    notes: "Order completed.",
  },
];

/* =========================================
   STATUS OPTIONS
========================================= */

const statusOptions = [
  "Pending Review",
  "Quotation Sent",
  "Approved",
  "Printing",
  "Quality Check",
  "Ready for Dispatch",
  "Shipped",
  "Completed",
  "Rejected",
];

const emptyRequest = {
  customer: "",
  email: "",
  phone: "",
  project: "",
  material: "PLA",
  color: "",
  quantity: 1,
  fileName: "",
  fileType: "",
  fileSize: "",
  description: "",
  requestDate: new Date().toISOString().slice(0, 10),
  requiredDate: "",
  status: "Pending Review",
  approval: "Not Sent",
  printCost: 0,
  materialCost: 0,
  deliveryCharge: 0,
  notes: "",
};

/* =========================================
   MAIN COMPONENT
========================================= */

export default function SellerCustomStudio() {
  const [requests, setRequests] = useState(initialRequests);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [selectedRequest, setSelectedRequest] = useState(null);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);

  const [showQuotation, setShowQuotation] = useState(false);
  const [quotationRequest, setQuotationRequest] = useState(null);

  const [form, setForm] = useState(emptyRequest);
  const [notice, setNotice] = useState("");

  const [file, setFile] = useState(null);

  /* =========================================
     NOTIFICATION
  ========================================= */

  const showNotice = (message) => {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 3000);
  };

  /* =========================================
     SEARCH AND FILTER
  ========================================= */

  const filteredRequests = useMemo(() => {
    const term = search.toLowerCase();

    return requests.filter((request) => {
      const matchesSearch =
        request.id.toLowerCase().includes(term) ||
        request.customer.toLowerCase().includes(term) ||
        request.project.toLowerCase().includes(term) ||
        request.material.toLowerCase().includes(term);

      const matchesStatus =
        statusFilter === "All" ||
        request.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [requests, search, statusFilter]);

  /* =========================================
     STATISTICS
  ========================================= */

  const totalRequests = requests.length;

  const pendingRequests = requests.filter(
    (item) => item.status === "Pending Review"
  ).length;

  const quotationRequests = requests.filter(
    (item) => item.status === "Quotation Sent"
  ).length;

  const activeRequests = requests.filter((item) =>
    ["Approved", "Printing", "Quality Check", "Ready for Dispatch", "Shipped"].includes(item.status)
  ).length;

  const completedRequests = requests.filter(
    (item) => item.status === "Completed"
  ).length;

  /* =========================================
     FILE HANDLING
  ========================================= */

  const handleFileChange = (event) => {
    const selectedFile = event.target.files?.[0];

    if (!selectedFile) return;

    const extension = selectedFile.name.split(".").pop().toLowerCase();

    if (!["stl", "obj", "3mf"].includes(extension)) {
      showNotice("Only STL, OBJ and 3MF files are supported.");
      event.target.value = "";
      return;
    }

    if (selectedFile.size > 50 * 1024 * 1024) {
      showNotice("File size must be less than 50 MB.");
      event.target.value = "";
      return;
    }

    setFile(selectedFile);

    setForm((current) => ({
      ...current,
      fileName: selectedFile.name,
      fileType: extension.toUpperCase(),
      fileSize: `${(selectedFile.size / (1024 * 1024)).toFixed(2)} MB`,
    }));
  };

  /* =========================================
     ADD REQUEST
  ========================================= */

  const openAddForm = () => {
    setEditingId(null);
    setFile(null);
    setForm(emptyRequest);
    setShowForm(true);
  };

  /* =========================================
     EDIT REQUEST
  ========================================= */

  const openEditForm = (request) => {
    setEditingId(request.id);
    setFile(null);

    setForm({
      ...request,
      quantity: request.quantity,
    });

    setShowForm(true);
  };

  /* =========================================
     SAVE REQUEST
  ========================================= */

  const saveRequest = (event) => {
    event.preventDefault();

    if (
      !form.customer.trim() ||
      !form.email.trim() ||
      !form.project.trim() ||
      !form.phone.trim()
    ) {
      showNotice("Please complete the required customer and project details.");
      return;
    }

    const updatedRequest = {
      ...form,
      quantity: Number(form.quantity),
      printCost: Number(form.printCost),
      materialCost: Number(form.materialCost),
      deliveryCharge: Number(form.deliveryCharge),
    };

    if (editingId) {
      setRequests((current) =>
        current.map((item) =>
          item.id === editingId
            ? { ...updatedRequest, id: editingId }
            : item
        )
      );

      showNotice("Custom studio request updated.");
    } else {
      const newRequest = {
        ...updatedRequest,
        id: `CS-${Date.now().toString().slice(-6)}`,
      };

      setRequests((current) => [newRequest, ...current]);

      showNotice("New custom request added.");
    }

    setShowForm(false);
    setFile(null);
  };

  /* =========================================
     DELETE REQUEST
  ========================================= */

  const deleteRequest = (id) => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this custom request?"
    );

    if (!confirmed) return;

    setRequests((current) =>
      current.filter((item) => item.id !== id)
    );

    setSelectedRequest(null);
    showNotice("Request deleted successfully.");
  };

  /* =========================================
     OPEN QUOTATION
  ========================================= */

  const openQuotation = (request) => {
    setQuotationRequest({ ...request });
    setShowQuotation(true);
  };

  /* =========================================
     SAVE QUOTATION
  ========================================= */

  const saveQuotation = (event) => {
    event.preventDefault();

    if (!quotationRequest) return;

    const updatedRequest = {
      ...quotationRequest,
      status: "Quotation Sent",
      approval: "Waiting",
    };

    setRequests((current) =>
      current.map((item) =>
        item.id === updatedRequest.id
          ? updatedRequest
          : item
      )
    );

    setShowQuotation(false);
    setSelectedRequest(updatedRequest);

    showNotice("Quotation prepared. Customer approval is pending.");
  };

  /* =========================================
     UPDATE PRODUCTION STATUS
  ========================================= */

  const updateStatus = (id, newStatus) => {
    setRequests((current) =>
      current.map((item) => {
        if (item.id !== id) return item;

        return {
          ...item,
          status: newStatus,
          approval:
            newStatus === "Rejected"
              ? "Rejected"
              : item.approval,
        };
      })
    );

    setSelectedRequest((current) =>
      current?.id === id
        ? {
            ...current,
            status: newStatus,
            approval:
              newStatus === "Rejected"
                ? "Rejected"
                : current.approval,
          }
        : current
    );

    showNotice("Request status updated.");
  };

  /* =========================================
     ORDER INTEGRATION PREVIEW
  ========================================= */

  const createOrder = (request) => {
    if (request.approval !== "Approved") {
      showNotice("Only customer-approved quotations can become orders.");
      return;
    }

    if (request.status === "Rejected") {
      showNotice("Rejected requests cannot become orders.");
      return;
    }

    showNotice(
      "Order integration will be connected through the backend. This request is not yet saved as a real order."
    );
  };

  /* =========================================
     TOTAL QUOTATION
  ========================================= */

  const quotationTotal = quotationRequest
    ? Number(quotationRequest.printCost) +
      Number(quotationRequest.materialCost) +
      Number(quotationRequest.deliveryCharge)
    : 0;

  /* =========================================
     STATUS CLASS
  ========================================= */

  const getStatusClass = (status) => {
    const statusMap = {
      "Pending Review": "pending",
      "Quotation Sent": "quoted",
      Approved: "approved",
      Printing: "printing",
      "Quality Check": "quality",
      "Ready for Dispatch": "ready",
      Shipped: "shipped",
      Completed: "completed",
      Rejected: "rejected",
    };

    return statusMap[status] || "pending";
  };

  /* =========================================
     RENDER
  ========================================= */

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
            Manage custom 3D printing requests, quotations and production.
          </p>
        </div>

        <button
          className="custom-primary-button"
          onClick={openAddForm}
        >
          <Plus size={18} />
          Add Request
        </button>
      </div>

      {/* NOTIFICATION */}

      {notice && (
        <div className="custom-notice">
          <CheckCircle size={18} />
          <span>{notice}</span>

          <button onClick={() => setNotice("")}>
            <X size={17} />
          </button>
        </div>
      )}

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
            <span>Pending Review</span>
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
              Review customer requirements and manage custom print projects.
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
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option value="All">All Statuses</option>

              {statusOptions.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </div>

          <span className="custom-result-count">
            {filteredRequests.length} requests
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
                      {request.id}
                    </strong>
                  </td>

                  <td>
                    <div className="custom-customer-cell">
                      <div className="custom-customer-avatar">
                        {request.customer.charAt(0).toUpperCase()}
                      </div>

                      <div>
                        <strong>{request.customer}</strong>
                        <small>{request.email}</small>
                      </div>
                    </div>
                  </td>

                  <td>
                    <strong>{request.project}</strong>
                    <small>{request.quantity} item(s)</small>
                  </td>

                  <td>
                    <span className="custom-material-badge">
                      {request.material}
                    </span>

                    <small>{request.color}</small>
                  </td>

                  <td>
                    <div className="custom-file-cell">
                      <FileBox size={19} />

                      <div>
                        <strong>{request.fileName}</strong>
                        <small>
                          {request.fileType} Â· {request.fileSize}
                        </small>
                      </div>
                    </div>
                  </td>

                  <td>
                    {request.requestDate}
                  </td>

                  <td>
                    <span
                      className={`custom-status ${getStatusClass(
                        request.status
                      )}`}
                    >
                      {request.status}
                    </span>
                  </td>

                  <td>
                    <div className="custom-action-buttons">

                      <button
                        title="View details"
                        onClick={() => setSelectedRequest(request)}
                      >
                        <Eye size={16} />
                      </button>

                      <button
                        title="Edit request"
                        onClick={() => openEditForm(request)}
                      >
                        <Pencil size={16} />
                      </button>

                      <button
                        className="delete"
                        title="Delete request"
                        onClick={() => deleteRequest(request.id)}
                      >
                        <Trash2 size={16} />
                      </button>

                    </div>
                  </td>

                </tr>
              ))}

              {filteredRequests.length === 0 && (
                <tr>
                  <td colSpan="8" className="custom-empty">
                    No custom print requests found.
                  </td>
                </tr>
              )}

            </tbody>
          </table>

        </div>

      </section>

      {/* REQUEST DETAILS MODAL */}

      {selectedRequest && (
        <div
          className="custom-modal-overlay"
          onClick={() => setSelectedRequest(null)}
        >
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

                <p>{selectedRequest.id}</p>
              </div>

              <button
                onClick={() => setSelectedRequest(null)}
                className="custom-modal-close"
              >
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
                    <strong>{selectedRequest.email}</strong>
                  </div>

                  <div>
                    <span>Phone Number</span>
                    <strong>{selectedRequest.phone}</strong>
                  </div>

                  <div>
                    <span>Request Date</span>
                    <strong>{selectedRequest.requestDate}</strong>
                  </div>

                  <div>
                    <span>Required Date</span>
                    <strong>
                      {selectedRequest.requiredDate || "Not specified"}
                    </strong>
                  </div>

                  <div>
                    <span>Current Status</span>
                    <strong>
                      <span
                        className={`custom-status ${getStatusClass(
                          selectedRequest.status
                        )}`}
                      >
                        {selectedRequest.status}
                      </span>
                    </strong>
                  </div>

                </div>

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
                      {selectedRequest.fileType || "N/A"} Â·{" "}
                      {selectedRequest.fileSize || "N/A"}
                    </span>
                  </div>

                  <span className="custom-model-label">
                    3D MODEL
                  </span>

                </div>

                <p className="custom-description">
                  {selectedRequest.description || "No description provided."}
                </p>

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
                </div>

              </div>

              {/* QUOTATION */}

              <div className="custom-detail-section">

                <h3>
                  <IndianRupee size={17} />
                  Quotation Summary
                </h3>

                <div className="custom-price-list">

                  <div>
                    <span>Printing Cost</span>
                    <strong>
                      ₹{Number(selectedRequest.printCost).toLocaleString("en-IN")}
                    </strong>
                  </div>

                  <div>
                    <span>Material Cost</span>
                    <strong>
                      ₹{Number(selectedRequest.materialCost).toLocaleString("en-IN")}
                    </strong>
                  </div>

                  <div>
                    <span>Delivery Charge</span>
                    <strong>
                      ₹{Number(selectedRequest.deliveryCharge).toLocaleString("en-IN")}
                    </strong>
                  </div>

                  <div className="custom-price-total">
                    <span>Total Quotation</span>
                    <strong>
                      ₹{(
                        Number(selectedRequest.printCost) +
                        Number(selectedRequest.materialCost) +
                        Number(selectedRequest.deliveryCharge)
                      ).toLocaleString("en-IN")}
                    </strong>
                  </div>

                </div>

                <div className="custom-approval-row">
                  <span>Customer Approval</span>

                  <strong>{selectedRequest.approval}</strong>
                </div>

              </div>

              {/* PRODUCTION */}

              <div className="custom-detail-section">

                <h3>
                  <Printer size={17} />
                  Production Management
                </h3>

                <label className="custom-field-label">
                  Update Production Status

                  <select
                    value={selectedRequest.status}
                    onChange={(event) =>
                      updateStatus(
                        selectedRequest.id,
                        event.target.value
                      )
                    }
                  >
                    {statusOptions.map((status) => (
                      <option key={status} value={status}>
                        {status}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="custom-field-label">
                  Internal Notes

                  <textarea
                    value={selectedRequest.notes}
                    placeholder="Add internal production notes..."
                    onChange={(event) => {
                      const updated = {
                        ...selectedRequest,
                        notes: event.target.value,
                      };

                      setSelectedRequest(updated);

                      setRequests((current) =>
                        current.map((item) =>
                          item.id === updated.id ? updated : item
                        )
                      );
                    }}
                  />
                </label>

              </div>

            </div>

            <div className="custom-modal-actions">

              <button
                className="custom-secondary-button"
                onClick={() => openQuotation(selectedRequest)}
              >
                <IndianRupee size={16} />
                Prepare Quotation
              </button>

              <button
                className="custom-primary-button"
                onClick={() => createOrder(selectedRequest)}
                disabled={selectedRequest.approval !== "Approved"}
              >
                <ShoppingBagIcon />
                Create Order
              </button>

            </div>

          </div>
        </div>
      )}

      {/* ADD / EDIT REQUEST MODAL */}

      {showForm && (
        <div
          className="custom-modal-overlay"
          onClick={() => setShowForm(false)}
        >
          <form
            className="custom-modal"
            onClick={(event) => event.stopPropagation()}
            onSubmit={saveRequest}
          >

            <div className="custom-modal-heading">

              <div>
                <span className="custom-modal-eyebrow">
                  CUSTOM STUDIO
                </span>

                <h2>
                  {editingId ? "Edit Request" : "Add Custom Request"}
                </h2>

                <p>Enter customer and project information.</p>
              </div>

              <button
                type="button"
                className="custom-modal-close"
                onClick={() => setShowForm(false)}
              >
                <X />
              </button>

            </div>

            <div className="custom-form-grid">

              <label>
                Customer Name *
                <input
                  required
                  value={form.customer}
                  onChange={(event) =>
                    setForm({ ...form, customer: event.target.value })
                  }
                  placeholder="Customer name"
                />
              </label>

              <label>
                Email Address *
                <input
                  required
                  type="email"
                  value={form.email}
                  onChange={(event) =>
                    setForm({ ...form, email: event.target.value })
                  }
                  placeholder="customer@email.com"
                />
              </label>

              <label>
                Phone Number *
                <input
                  required
                  value={form.phone}
                  onChange={(event) =>
                    setForm({ ...form, phone: event.target.value })
                  }
                  placeholder="+91"
                />
              </label>

              <label>
                Project Name *
                <input
                  required
                  value={form.project}
                  onChange={(event) =>
                    setForm({ ...form, project: event.target.value })
                  }
                  placeholder="Custom project name"
                />
              </label>

              <label>
                Material
                <select
                  value={form.material}
                  onChange={(event) =>
                    setForm({ ...form, material: event.target.value })
                  }
                >
                  <option>PLA</option>
                  <option>PETG</option>
                  <option>TPU</option>
                  <option>PVA</option>
                  <option>ABS</option>
                  <option>ASA</option>
                </select>
              </label>

              <label>
                Color
                <input
                  value={form.color}
                  onChange={(event) =>
                    setForm({ ...form, color: event.target.value })
                  }
                  placeholder="e.g. Black"
                />
              </label>

              <label>
                Quantity
                <input
                  required
                  type="number"
                  min="1"
                  value={form.quantity}
                  onChange={(event) =>
                    setForm({ ...form, quantity: event.target.value })
                  }
                />
              </label>

              <label>
                Required Date
                <input
                  type="date"
                  value={form.requiredDate}
                  onChange={(event) =>
                    setForm({ ...form, requiredDate: event.target.value })
                  }
                />
              </label>

              <label className="custom-full-field">
                Upload 3D Model (STL / OBJ / 3MF)
                <div className="custom-upload-box">
                  <Upload size={23} />

                  <strong>
                    {file?.name || form.fileName || "Choose 3D model file"}
                  </strong>

                  <span>Maximum file size: 50 MB</span>

                  <input
                    type="file"
                    accept=".stl,.obj,.3mf"
                    onChange={handleFileChange}
                  />
                </div>
              </label>

              <label className="custom-full-field">
                Project Description
                <textarea
                  rows="3"
                  value={form.description}
                  onChange={(event) =>
                    setForm({ ...form, description: event.target.value })
                  }
                  placeholder="Describe the custom printing requirements..."
                />
              </label>

              <label>
                Printing Cost (₹)
                <input
                  type="number"
                  min="0"
                  value={form.printCost}
                  onChange={(event) =>
                    setForm({ ...form, printCost: event.target.value })
                  }
                />
              </label>

              <label>
                Material Cost (₹)
                <input
                  type="number"
                  min="0"
                  value={form.materialCost}
                  onChange={(event) =>
                    setForm({ ...form, materialCost: event.target.value })
                  }
                />
              </label>

              <label>
                Delivery Charge (₹)
                <input
                  type="number"
                  min="0"
                  value={form.deliveryCharge}
                  onChange={(event) =>
                    setForm({ ...form, deliveryCharge: event.target.value })
                  }
                />
              </label>

            </div>

            <div className="custom-modal-actions">

              <button
                type="button"
                className="custom-secondary-button"
                onClick={() => setShowForm(false)}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="custom-primary-button"
              >
                <CheckCircle size={17} />
                {editingId ? "Save Changes" : "Add Request"}
              </button>

            </div>

          </form>
        </div>
      )}

      {/* QUOTATION MODAL */}

      {showQuotation && quotationRequest && (
        <div
          className="custom-modal-overlay"
          onClick={() => setShowQuotation(false)}
        >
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
                  {quotationRequest.project} Â· {quotationRequest.id}
                </p>
              </div>

              <button
                type="button"
                className="custom-modal-close"
                onClick={() => setShowQuotation(false)}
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
                  required
                  value={quotationRequest.printCost}
                  onChange={(event) =>
                    setQuotationRequest({
                      ...quotationRequest,
                      printCost: event.target.value,
                    })
                  }
                />
              </label>

              <label>
                Material Cost (₹)
                <input
                  type="number"
                  min="0"
                  required
                  value={quotationRequest.materialCost}
                  onChange={(event) =>
                    setQuotationRequest({
                      ...quotationRequest,
                      materialCost: event.target.value,
                    })
                  }
                />
              </label>

              <label className="custom-full-field">
                Delivery Charge (₹)
                <input
                  type="number"
                  min="0"
                  required
                  value={quotationRequest.deliveryCharge}
                  onChange={(event) =>
                    setQuotationRequest({
                      ...quotationRequest,
                      deliveryCharge: event.target.value,
                    })
                  }
                />
              </label>

            </div>

            <div className="custom-quotation-total">

              <span>Total Quotation</span>

              <strong>
                ₹{quotationTotal.toLocaleString("en-IN")}
              </strong>

            </div>

            <div className="custom-modal-actions">

              <button
                type="button"
                className="custom-secondary-button"
                onClick={() => setShowQuotation(false)}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="custom-primary-button"
              >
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

/* Small icon component */

function ShoppingBagIcon() {
  return <Package size={17} />;
}

