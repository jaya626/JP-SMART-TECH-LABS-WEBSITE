
import { useMemo, useState } from "react";
import {
  Wallet,
  CreditCard,
  IndianRupee,
  Clock,
  CheckCircle,
  XCircle,
  Search,
  Download,
  ArrowUpRight,
  ArrowDownLeft,
  RefreshCw,
  Eye,
  X,
  CalendarDays,
  Filter,
  Building2,
  Smartphone,
  Landmark,
  Receipt,
  TrendingUp,
  CircleDollarSign,
} from "lucide-react";

import "../../styles/seller/seller-payments.css";

const initialTransactions = [
  {
    id: "TXN-2026-001",
    orderId: "ORD-2026-1045",
    customer: "Arun Kumar",
    email: "arun@example.com",
    method: "UPI",
    date: "2026-11-29",
    amount: 2850,
    fee: 50,
    status: "Successful",
    gateway: "Razorpay",
    reference: "pay_demo_001",
  },
  {
    id: "TXN-2026-002",
    orderId: "ORD-2026-1044",
    customer: "Priya Sharma",
    email: "priya@example.com",
    method: "Credit Card",
    date: "2026-11-28",
    amount: 4200,
    fee: 75,
    status: "Successful",
    gateway: "Razorpay",
    reference: "pay_demo_002",
  },
  {
    id: "TXN-2026-003",
    orderId: "ORD-2026-1043",
    customer: "Rahul S",
    email: "rahul@example.com",
    method: "Net Banking",
    date: "2026-11-28",
    amount: 1800,
    fee: 0,
    status: "Pending",
    gateway: "Razorpay",
    reference: "pay_demo_003",
  },
  {
    id: "TXN-2026-004",
    orderId: "ORD-2026-1042",
    customer: "Divya R",
    email: "divya@example.com",
    method: "UPI",
    date: "2026-11-27",
    amount: 1500,
    fee: 27,
    status: "Successful",
    gateway: "Razorpay",
    reference: "pay_demo_004",
  },
  {
    id: "TXN-2026-005",
    orderId: "ORD-2026-1041",
    customer: "Karthik M",
    email: "karthik@example.com",
    method: "Debit Card",
    date: "2026-11-26",
    amount: 3200,
    fee: 0,
    status: "Failed",
    gateway: "Razorpay",
    reference: "pay_demo_005",
  },
  {
    id: "TXN-2026-006",
    orderId: "ORD-2026-1040",
    customer: "Meena S",
    email: "meena@example.com",
    method: "UPI",
    date: "2026-11-25",
    amount: 5600,
    fee: 100,
    status: "Successful",
    gateway: "Razorpay",
    reference: "pay_demo_006",
  },
];

const initialPayouts = [
  {
    id: "PO-2026-001",
    date: "2026-11-25",
    amount: 12500,
    method: "Bank Transfer",
    account: "XXXX XXXX 4521",
    status: "Processed",
    reference: "payout_demo_001",
  },
  {
    id: "PO-2026-002",
    date: "2026-11-20",
    amount: 8500,
    method: "Bank Transfer",
    account: "XXXX XXXX 4521",
    status: "Processed",
    reference: "payout_demo_002",
  },
  {
    id: "PO-2026-003",
    date: "2026-11-29",
    amount: 6200,
    method: "Bank Transfer",
    account: "XXXX XXXX 4521",
    status: "Processing",
    reference: "payout_demo_003",
  },
];

const paymentMethods = [
  {
    name: "UPI",
    description: "Google Pay, PhonePe, Paytm and other UPI apps",
    icon: Smartphone,
    status: "Enabled",
  },
  {
    name: "Credit & Debit Cards",
    description: "Visa, Mastercard and supported cards",
    icon: CreditCard,
    status: "Enabled",
  },
  {
    name: "Net Banking",
    description: "Supported Indian banking partners",
    icon: Landmark,
    status: "Enabled",
  },
];

const formatCurrency = (amount) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);

const formatDate = (date) =>
  new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

function SellerPayments() {
  const [transactions, setTransactions] = useState(initialTransactions);
  const [payouts] = useState(initialPayouts);
  const [activeTab, setActiveTab] = useState("transactions");
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [selectedTransaction, setSelectedTransaction] = useState(null);
  const [notice, setNotice] = useState("");

  const successfulTransactions = transactions.filter(
    (item) => item.status === "Successful"
  );

  const pendingTransactions = transactions.filter(
    (item) => item.status === "Pending"
  );

  const failedTransactions = transactions.filter(
    (item) => item.status === "Failed"
  );

  const totalCollected = successfulTransactions.reduce(
    (sum, item) => sum + item.amount,
    0
  );

  const totalFees = successfulTransactions.reduce(
    (sum, item) => sum + item.fee,
    0
  );

  const netCollected = totalCollected - totalFees;

  const pendingPayout = payouts
    .filter((item) => item.status === "Processing")
    .reduce((sum, item) => sum + item.amount, 0);

  const availableBalance = netCollected - pendingPayout - 21000;

  const filteredTransactions = useMemo(() => {
    return transactions.filter((item) => {
      const search = searchTerm.toLowerCase();

      const matchesSearch =
        item.id.toLowerCase().includes(search) ||
        item.orderId.toLowerCase().includes(search) ||
        item.customer.toLowerCase().includes(search) ||
        item.method.toLowerCase().includes(search);

      const matchesStatus =
        statusFilter === "All" || item.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [transactions, searchTerm, statusFilter]);

  const showNotice = (message) => {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 3000);
  };

  const downloadTransactions = () => {
    const headers = [
      "Transaction ID",
      "Order ID",
      "Customer",
      "Payment Method",
      "Date",
      "Amount",
      "Gateway Fee",
      "Status",
      "Gateway Reference",
    ];

    const rows = transactions.map((item) => [
      item.id,
      item.orderId,
      item.customer,
      item.method,
      item.date,
      item.amount,
      item.fee,
      item.status,
      item.reference,
    ]);

    const csv = [headers, ...rows]
      .map((row) =>
        row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(",")
      )
      .join("\n");

    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "jp-smart-tech-payment-transactions.csv";
    link.click();

    URL.revokeObjectURL(url);
    showNotice("Transaction report downloaded.");
  };

  const handleStatusUpdate = (id, status) => {
    setTransactions((previous) =>
      previous.map((item) =>
        item.id === id ? { ...item, status } : item
      )
    );
    setSelectedTransaction(null);
    showNotice(`Demo transaction status changed to ${status}.`);
  };

  const tabs = [
    { id: "transactions", label: "Transactions", icon: Receipt },
    { id: "payouts", label: "Payout History", icon: Wallet },
    { id: "methods", label: "Payment Methods", icon: CreditCard },
  ];

  return (
    <div className="seller-payments-page">
      <div className="payments-page-header">
        <div>
          <span className="payments-eyebrow">FINANCE MANAGEMENT</span>
          <h1>Payments & Payouts</h1>
          <p>
            Monitor customer payments, gateway fees and seller settlements.
          </p>
        </div>

        <button className="payments-export-btn" onClick={downloadTransactions}>
          <Download size={16} />
          Export Transactions
        </button>
      </div>

      <div className="payments-demo-notice">
        <span className="payments-demo-dot" />
        Demo data — Razorpay and bank settlement integration will be connected
        during backend development.
      </div>

      <section className="payments-summary-grid">
        <div className="payments-summary-card">
          <div className="payments-summary-top">
            <span>Total Collected</span>
            <div className="payments-icon purple">
              <IndianRupee size={19} />
            </div>
          </div>
          <h2>{formatCurrency(totalCollected)}</h2>
          <p>
            <TrendingUp size={13} /> Successful customer payments
          </p>
        </div>

        <div className="payments-summary-card">
          <div className="payments-summary-top">
            <span>Successful Payments</span>
            <div className="payments-icon green">
              <CheckCircle size={19} />
            </div>
          </div>
          <h2>{successfulTransactions.length}</h2>
          <p>Completed payment transactions</p>
        </div>

        <div className="payments-summary-card">
          <div className="payments-summary-top">
            <span>Pending Payments</span>
            <div className="payments-icon orange">
              <Clock size={19} />
            </div>
          </div>
          <h2>{pendingTransactions.length}</h2>
          <p>Awaiting payment confirmation</p>
        </div>

        <div className="payments-summary-card">
          <div className="payments-summary-top">
            <span>Failed Payments</span>
            <div className="payments-icon red">
              <XCircle size={19} />
            </div>
          </div>
          <h2>{failedTransactions.length}</h2>
          <p>Unsuccessful payment attempts</p>
        </div>
      </section>

      <section className="payments-balance-grid">
        <div className="payments-balance-card main-balance">
          <div className="balance-card-heading">
            <div>
              <span>SELLER BALANCE</span>
              <h3>Available Balance</h3>
            </div>
            <div className="balance-icon">
              <Wallet size={23} />
            </div>
          </div>

          <h2>{formatCurrency(availableBalance)}</h2>
          <p>Illustrative demo balance after sample settlements</p>

          <div className="balance-card-footer">
            <span>
              <CheckCircle size={14} /> Gateway: Razorpay
            </span>
            <span>Demo account</span>
          </div>
        </div>

        <div className="payments-balance-card">
          <div className="balance-small-icon orange">
            <Clock size={19} />
          </div>
          <span>Pending Settlements</span>
          <h2>{formatCurrency(pendingPayout)}</h2>
          <p>Sample payouts currently processing</p>
        </div>

        <div className="payments-balance-card">
          <div className="balance-small-icon purple">
            <Receipt size={19} />
          </div>
          <span>Gateway Fees</span>
          <h2>{formatCurrency(totalFees)}</h2>
          <p>Fees recorded in successful demo payments</p>
        </div>
      </section>

      <section className="payments-content-card">
        <div className="payments-tabs">
          {tabs.map((tab) => {
            const Icon = tab.icon;

            return (
              <button
                key={tab.id}
                className={activeTab === tab.id ? "active" : ""}
                onClick={() => setActiveTab(tab.id)}
              >
                <Icon size={16} />
                {tab.label}
              </button>
            );
          })}
        </div>

        {activeTab === "transactions" && (
          <div className="payments-tab-content">
            <div className="payments-section-heading">
              <div>
                <h3>Payment Transactions</h3>
                <p>Review payments received from your customers.</p>
              </div>
              <span className="payments-record-count">
                {filteredTransactions.length} records
              </span>
            </div>

            <div className="payments-toolbar">
              <div className="payments-search">
                <Search size={16} />
                <input
                  type="text"
                  placeholder="Search transaction, order or customer..."
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                />
              </div>

              <div className="payments-filter">
                <Filter size={15} />
                <select
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value)}
                >
                  <option value="All">All Status</option>
                  <option value="Successful">Successful</option>
                  <option value="Pending">Pending</option>
                  <option value="Failed">Failed</option>
                </select>
              </div>
            </div>

            <div className="payments-table-wrapper">
              <table className="payments-table">
                <thead>
                  <tr>
                    <th>TRANSACTION</th>
                    <th>CUSTOMER</th>
                    <th>PAYMENT METHOD</th>
                    <th>DATE</th>
                    <th>AMOUNT</th>
                    <th>STATUS</th>
                    <th>ACTION</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredTransactions.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <strong>{item.id}</strong>
                        <small>{item.orderId}</small>
                      </td>
                      <td>
                        <strong>{item.customer}</strong>
                        <small>{item.email}</small>
                      </td>
                      <td>
                        <span className="payment-method-label">
                          <CreditCard size={14} />
                          {item.method}
                        </span>
                      </td>
                      <td>{formatDate(item.date)}</td>
                      <td>
                        <strong>{formatCurrency(item.amount)}</strong>
                        <small>Fee: {formatCurrency(item.fee)}</small>
                      </td>
                      <td>
                        <span
                          className={`payment-status ${item.status.toLowerCase()}`}
                        >
                          {item.status === "Successful" && (
                            <CheckCircle size={12} />
                          )}
                          {item.status === "Pending" && <Clock size={12} />}
                          {item.status === "Failed" && <XCircle size={12} />}
                          {item.status}
                        </span>
                      </td>
                      <td>
                        <button
                          className="payments-view-btn"
                          onClick={() => setSelectedTransaction(item)}
                          title="View transaction"
                        >
                          <Eye size={16} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {filteredTransactions.length === 0 && (
                <div className="payments-empty">
                  <Search size={25} />
                  <h4>No transactions found</h4>
                  <p>Try changing your search or status filter.</p>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === "payouts" && (
          <div className="payments-tab-content">
            <div className="payments-section-heading">
              <div>
                <h3>Payout History</h3>
                <p>Track settlements sent to your registered bank account.</p>
              </div>
            </div>

            <div className="payout-account-card">
              <div className="payout-account-icon">
                <Building2 size={21} />
              </div>
              <div>
                <strong>Registered Bank Account</strong>
                <p>Account ending in 4521 · Demo account details</p>
              </div>
              <span className="payment-status successful">
                <CheckCircle size={12} /> Demo
              </span>
            </div>

            <div className="payments-table-wrapper">
              <table className="payments-table">
                <thead>
                  <tr>
                    <th>PAYOUT ID</th>
                    <th>DATE</th>
                    <th>DESTINATION</th>
                    <th>AMOUNT</th>
                    <th>STATUS</th>
                    <th>REFERENCE</th>
                  </tr>
                </thead>
                <tbody>
                  {payouts.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <strong>{item.id}</strong>
                      </td>
                      <td>{formatDate(item.date)}</td>
                      <td>
                        <strong>{item.method}</strong>
                        <small>{item.account}</small>
                      </td>
                      <td>
                        <strong>{formatCurrency(item.amount)}</strong>
                      </td>
                      <td>
                        <span
                          className={`payment-status ${
                            item.status === "Processed"
                              ? "successful"
                              : "pending"
                          }`}
                        >
                          {item.status === "Processed" ? (
                            <CheckCircle size={12} />
                          ) : (
                            <RefreshCw size={12} />
                          )}
                          {item.status}
                        </span>
                      </td>
                      <td>{item.reference}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === "methods" && (
          <div className="payments-tab-content">
            <div className="payments-section-heading">
              <div>
                <h3>Accepted Payment Methods</h3>
                <p>
                  Payment options planned for customer checkout through
                  Razorpay.
                </p>
              </div>
            </div>

            <div className="payment-methods-list">
              {paymentMethods.map((method) => {
                const Icon = method.icon;

                return (
                  <div className="payment-method-card" key={method.name}>
                    <div className="payment-method-icon">
                      <Icon size={21} />
                    </div>
                    <div className="payment-method-info">
                      <strong>{method.name}</strong>
                      <p>{method.description}</p>
                    </div>
                    <span className="payment-status successful">
                      <CheckCircle size={12} />
                      {method.status}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="razorpay-info-card">
              <div className="razorpay-info-icon">
                <CircleDollarSign size={22} />
              </div>
              <div>
                <h4>Razorpay Integration</h4>
                <p>
                  These are planned checkout methods. Actual availability,
                  payment verification, fees, refunds and settlements will
                  depend on your Razorpay account configuration and backend
                  integration.
                </p>
              </div>
            </div>
          </div>
        )}
      </section>

      <section className="payments-reconciliation-card">
        <div className="reconciliation-icon">
          <ArrowDownLeft size={21} />
        </div>
        <div>
          <h3>Payment Reconciliation</h3>
          <p>
            Compare successful customer payments, gateway fees and bank
            settlements. The current figures are sample data and will be
            reconciled against verified Razorpay records after integration.
          </p>
        </div>
        <div className="reconciliation-net">
          <span>Collected after recorded fees</span>
          <strong>{formatCurrency(netCollected)}</strong>
        </div>
      </section>

      {selectedTransaction && (
        <div
          className="payments-modal-overlay"
          onClick={() => setSelectedTransaction(null)}
        >
          <div
            className="payments-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="payments-modal-header">
              <div>
                <span>TRANSACTION DETAILS</span>
                <h3>{selectedTransaction.id}</h3>
              </div>
              <button onClick={() => setSelectedTransaction(null)}>
                <X size={19} />
              </button>
            </div>

            <div className="payments-detail-list">
              <div>
                <span>Order ID</span>
                <strong>{selectedTransaction.orderId}</strong>
              </div>
              <div>
                <span>Customer</span>
                <strong>{selectedTransaction.customer}</strong>
              </div>
              <div>
                <span>Email</span>
                <strong>{selectedTransaction.email}</strong>
              </div>
              <div>
                <span>Payment Method</span>
                <strong>{selectedTransaction.method}</strong>
              </div>
              <div>
                <span>Payment Date</span>
                <strong>{formatDate(selectedTransaction.date)}</strong>
              </div>
              <div>
                <span>Gateway</span>
                <strong>{selectedTransaction.gateway}</strong>
              </div>
              <div>
                <span>Gateway Reference</span>
                <strong>{selectedTransaction.reference}</strong>
              </div>
              <div>
                <span>Payment Amount</span>
                <strong>{formatCurrency(selectedTransaction.amount)}</strong>
              </div>
              <div>
                <span>Gateway Fee</span>
                <strong>{formatCurrency(selectedTransaction.fee)}</strong>
              </div>
              <div>
                <span>Current Status</span>
                <strong>{selectedTransaction.status}</strong>
              </div>
            </div>

            <div className="payments-modal-footer">
              <button
                className="payments-close-btn"
                onClick={() => setSelectedTransaction(null)}
              >
                Close
              </button>
              {selectedTransaction.status !== "Successful" && (
                <button
                  className="payments-demo-update-btn"
                  onClick={() =>
                    handleStatusUpdate(
                      selectedTransaction.id,
                      "Successful"
                    )
                  }
                >
                  Mark Successful (Demo)
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {notice && (
        <div className="payments-toast">
          <CheckCircle size={16} />
          {notice}
        </div>
      )}
    </div>
  );
}

export default SellerPayments;
