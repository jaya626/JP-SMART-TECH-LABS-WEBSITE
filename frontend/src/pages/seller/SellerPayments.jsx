import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Wallet,
  CreditCard,
  IndianRupee,
  Clock,
  CheckCircle,
  XCircle,
  Search,
  Download,
  ArrowDownLeft,
  RefreshCw,
  Eye,
  X,
  Filter,
  Building2,
  Smartphone,
  Landmark,
  Receipt,
  TrendingUp,
  CircleDollarSign,
  Truck,
} from "lucide-react";

import "../../styles/seller/seller-payments.css";
import { getSellerPayments, getStoreSettings } from "../../services/sellerService";
import { getApiErrorMessage } from "../../services/api";
import { downloadCsv, formatDate as formatDateTime, formatRupees, titleCase } from "../../utils/sellerFormat";
import { SellerError, SellerLoading } from "../../components/seller/SellerState";

const METHOD_ICONS = {
  upi: Smartphone,
  card: CreditCard,
  netbanking: Landmark,
  wallet: Wallet,
  cod: Truck,
};

const STATUS_LABELS = {
  captured: "Successful",
  authorized: "Pending",
  created: "Pending",
  failed: "Failed",
  refunded: "Refunded",
  partially_refunded: "Partly Refunded",
};

// CSS class for a status label (reuses the existing three colours).
const statusClass = (status) =>
  status === "Successful" ? "successful" : status === "Pending" ? "pending" : "failed";

const formatCurrency = (paise) => formatRupees(paise, { decimals: true });

const formatDate = (date) => formatDateTime(date);

const toViewTransaction = (payment) => ({
  id: payment.id,
  ref: payment.razorpay_payment_id || payment.razorpay_order_id || payment.id.slice(0, 8).toUpperCase(),
  orderId: payment.orders?.order_number || "—",
  customer: payment.customer?.name || "Customer",
  email: payment.customer?.email || "",
  method: payment.payment_method ? titleCase(payment.payment_method) : "—",
  date: payment.paid_at || payment.created_at,
  amount: Number(payment.amount_paise || 0),
  fee: Number(payment.fee_paise || 0), // includes GST
  status: STATUS_LABELS[payment.payment_status] || titleCase(payment.payment_status),
  gateway: payment.payment_provider ? titleCase(payment.payment_provider) : "Razorpay",
  reference: payment.razorpay_payment_id || "—",
  failureReason: payment.failure_reason || "",
  refunds: payment.refunds || [],
});

function SellerPayments() {
  const [transactions, setTransactions] = useState([]);
  const [summary, setSummary] = useState(null);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [activeTab, setActiveTab] = useState("transactions");
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [selectedTransaction, setSelectedTransaction] = useState(null);
  const [notice, setNotice] = useState("");

  const loadPage = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const [payments, storeSettings] = await Promise.all([
        getSellerPayments(),
        getStoreSettings().catch(() => null),
      ]);
      setTransactions((payments?.payments || []).map(toViewTransaction));
      setSummary(payments?.summary || null);
      setSettings(storeSettings);
    } catch (error) {
      setLoadError(getApiErrorMessage(error, "Unable to load payments."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPage();
  }, [loadPage]);

  const successfulTransactions = transactions.filter((item) => item.status === "Successful");
  const pendingTransactions = transactions.filter((item) => item.status === "Pending");
  const failedTransactions = transactions.filter((item) => item.status === "Failed");

  const totalCollected = summary?.collected_paise || 0;
  const totalFees = summary?.fees_paise || 0;
  const totalRefunded = summary?.refunded_paise || 0;
  const netCollected = totalCollected - totalFees - totalRefunded;

  const refunds = useMemo(
    () =>
      transactions.flatMap((item) =>
        item.refunds.map((refund) => ({ ...refund, orderId: item.orderId, customer: item.customer }))
      ),
    [transactions]
  );

  const bank = settings?.bank;
  const paymentMethods = settings?.payment_methods?.methods || [];

  const filteredTransactions = useMemo(() => {
    const search = searchTerm.trim().toLowerCase();

    return transactions.filter((item) => {
      const matchesSearch =
        !search ||
        item.ref.toLowerCase().includes(search) ||
        item.orderId.toLowerCase().includes(search) ||
        item.customer.toLowerCase().includes(search) ||
        item.method.toLowerCase().includes(search);

      const matchesStatus = statusFilter === "All" || item.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [transactions, searchTerm, statusFilter]);

  const showNotice = (message) => {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 3000);
  };

  const downloadTransactions = () => {
    if (!transactions.length) {
      showNotice("There are no transactions to export yet.");
      return;
    }

    downloadCsv(
      "jp-smart-tech-payment-transactions.csv",
      transactions.map((item) => ({
        "Payment Reference": item.reference,
        "Order Number": item.orderId,
        Customer: item.customer,
        "Payment Method": item.method,
        Date: formatDate(item.date),
        "Amount (Rs)": (item.amount / 100).toFixed(2),
        "Gateway Fee (Rs)": (item.fee / 100).toFixed(2),
        Status: item.status,
      }))
    );
    showNotice("Transaction report downloaded.");
  };

  const tabs = [
    { id: "transactions", label: "Transactions", icon: Receipt },
    { id: "payouts", label: "Refunds & Payouts", icon: Wallet },
    { id: "methods", label: "Payment Methods", icon: CreditCard },
  ];

  if (loading) {
    return (
      <div className="seller-payments-page">
        <SellerLoading label="Loading payments..." />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="seller-payments-page">
        <SellerError message={loadError} onRetry={loadPage} />
      </div>
    );
  }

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
        Payments are recorded when customers pay through Razorpay at
        checkout. Razorpay settles the money to your bank account.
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
              <span>NET RECEIVED</span>
              <h3>After Fees &amp; Refunds</h3>
            </div>
            <div className="balance-icon">
              <Wallet size={23} />
            </div>
          </div>

          <h2>{formatCurrency(netCollected)}</h2>
          <p>Collected payments minus gateway fees and processed refunds</p>

          <div className="balance-card-footer">
            <span>
              <CheckCircle size={14} /> Gateway: Razorpay
            </span>
            <span>
              {bank?.hasAccountNumber ? `Bank ${bank.accountNumberMasked}` : "Bank account not added"}
            </span>
          </div>
        </div>

        <div className="payments-balance-card">
          <div className="balance-small-icon orange">
            <Clock size={19} />
          </div>
          <span>Refunded</span>
          <h2>{formatCurrency(totalRefunded)}</h2>
          <p>Refunds processed to customers</p>
        </div>

        <div className="payments-balance-card">
          <div className="balance-small-icon purple">
            <Receipt size={19} />
          </div>
          <span>Gateway Fees</span>
          <h2>{formatCurrency(totalFees)}</h2>
          <p>Razorpay fees (incl. GST) on successful payments</p>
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
                {filteredTransactions.length} {filteredTransactions.length === 1 ? "record" : "records"}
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
                  aria-label="Filter by payment status"
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value)}
                >
                  <option value="All">All Status</option>
                  {["Successful", "Pending", "Failed", "Refunded", "Partly Refunded"].map((status) => (
                    <option key={status} value={status}>{status}</option>
                  ))}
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
                        <strong>{item.ref}</strong>
                        <small>Order {item.orderId}</small>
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
                          className={`payment-status ${statusClass(item.status)}`}
                        >
                          {item.status === "Successful" && (
                            <CheckCircle size={12} />
                          )}
                          {item.status === "Pending" && <Clock size={12} />}
                          {statusClass(item.status) === "failed" && <XCircle size={12} />}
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
                  <p>
                    {transactions.length
                      ? "Try changing your search or status filter."
                      : "Customer payments will appear here after checkout goes live."}
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === "payouts" && (
          <div className="payments-tab-content">
            <div className="payments-section-heading">
              <div>
                <h3>Refunds &amp; Payouts</h3>
                <p>Razorpay pays out collected money to your registered bank account.</p>
              </div>
            </div>

            <div className="payout-account-card">
              <div className="payout-account-icon">
                <Building2 size={21} />
              </div>
              <div>
                <strong>Registered Bank Account</strong>
                <p>
                  {bank?.hasAccountNumber
                    ? `${bank.bankName || "Bank"} · ${bank.accountNumberMasked} · ${bank.ifsc || "IFSC not added"}`
                    : "No bank account added yet."}{" "}
                  <Link to="/seller/settings">Update in Account Settings</Link>
                </p>
              </div>
              <span className={`payment-status ${bank?.hasAccountNumber ? "successful" : "pending"}`}>
                {bank?.hasAccountNumber ? <CheckCircle size={12} /> : <Clock size={12} />}
                {bank?.hasAccountNumber ? "Added" : "Missing"}
              </span>
            </div>

            <div className="razorpay-info-card">
              <div className="razorpay-info-icon">
                <CircleDollarSign size={22} />
              </div>
              <div>
                <h4>Settlement history</h4>
                <p>
                  Razorpay settles payments to the bank account linked to your
                  Razorpay account (usually T+2 working days). Settlement
                  details are available in the Razorpay dashboard until
                  settlement syncing is added here.
                </p>
              </div>
            </div>

            <div className="payments-table-wrapper">
              <table className="payments-table">
                <thead>
                  <tr>
                    <th>ORDER</th>
                    <th>CUSTOMER</th>
                    <th>REQUESTED</th>
                    <th>AMOUNT</th>
                    <th>STATUS</th>
                    <th>REASON</th>
                  </tr>
                </thead>
                <tbody>
                  {refunds.map((refund) => (
                    <tr key={refund.id}>
                      <td>
                        <strong>{refund.orderId}</strong>
                      </td>
                      <td>{refund.customer}</td>
                      <td>{formatDate(refund.requested_at)}</td>
                      <td>
                        <strong>{formatCurrency(refund.amount_paise)}</strong>
                      </td>
                      <td>
                        <span
                          className={`payment-status ${
                            refund.refund_status === "processed" ? "successful" : refund.refund_status === "failed" ? "failed" : "pending"
                          }`}
                        >
                          {refund.refund_status === "processed" ? <CheckCircle size={12} /> : <RefreshCw size={12} />}
                          {titleCase(refund.refund_status)}
                        </span>
                      </td>
                      <td>{refund.refund_reason || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {refunds.length === 0 && (
                <div className="payments-empty">
                  <RefreshCw size={25} />
                  <h4>No refunds</h4>
                  <p>Refunds issued to customers will appear here.</p>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === "methods" && (
          <div className="payments-tab-content">
            <div className="payments-section-heading">
              <div>
                <h3>Accepted Payment Methods</h3>
                <p>
                  Payment options offered at checkout. Change them in{" "}
                  <Link to="/seller/store-management">Store Management</Link>.
                </p>
              </div>
            </div>

            <div className="payment-methods-list">
              {paymentMethods.map((method) => {
                const Icon = METHOD_ICONS[method.id] || CreditCard;

                return (
                  <div className="payment-method-card" key={method.id}>
                    <div className="payment-method-icon">
                      <Icon size={21} />
                    </div>
                    <div className="payment-method-info">
                      <strong>{method.name}</strong>
                      <p>{method.description}</p>
                    </div>
                    <span className={`payment-status ${method.enabled ? "successful" : "pending"}`}>
                      {method.enabled ? <CheckCircle size={12} /> : <XCircle size={12} />}
                      {method.enabled ? "Enabled" : "Off"}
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
                  Availability also depends on what is activated in your
                  Razorpay account. Fees, refunds and settlements follow your
                  Razorpay plan.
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
            Successful payments minus Razorpay fees and processed refunds.
            Compare this with the settlements in your Razorpay dashboard.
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
                <h3>{selectedTransaction.ref}</h3>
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
              {selectedTransaction.failureReason && (
                <div>
                  <span>Failure Reason</span>
                  <strong>{selectedTransaction.failureReason}</strong>
                </div>
              )}
            </div>

            <div className="payments-modal-footer">
              <button
                className="payments-close-btn"
                onClick={() => setSelectedTransaction(null)}
              >
                Close
              </button>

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
