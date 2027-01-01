import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  IndianRupee,
  ShoppingBag,
  Package,
  TrendingUp,
  TrendingDown,
  ArrowUpRight,
  Clock,
  CheckCircle,
  Truck,
  AlertCircle,
  AlertTriangle,
  XCircle,
  Mail,
  Star,
  Palette,
  Minus
} from "lucide-react";

import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer
} from "recharts";

import "../../styles/seller/seller-dashboard.css";
import { getAnalytics, getSellerDashboard } from "../../services/sellerService";
import { getApiErrorMessage } from "../../services/api";
import { formatDate, formatRupees } from "../../utils/sellerFormat";
import { SellerError, SellerLoading } from "../../components/seller/SellerState";

const STATUS_DISPLAY = {
  pending: { label: "Pending", className: "pending", icon: AlertCircle },
  confirmed: { label: "Confirmed", className: "processing", icon: Clock },
  processing: { label: "Processing", className: "processing", icon: Clock },
  shipped: { label: "Shipped", className: "shipped", icon: Truck },
  delivered: { label: "Delivered", className: "completed", icon: CheckCircle },
  cancelled: { label: "Cancelled", className: "cancelled", icon: XCircle }
};

// "+12.5%" style change from last month, or null when there is nothing to compare.
const percentChange = (current, previous) => {
  if (!previous) return current ? { text: "New", positive: true } : null;
  const change = ((current - previous) / previous) * 100;
  return {
    text: `${change >= 0 ? "+" : ""}${change.toFixed(1)}%`,
    positive: change >= 0
  };
};

const padCount = (value) => String(value || 0).padStart(2, "0");

const SellerDashboard = () => {
  const navigate = useNavigate();

  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  // CHART FILTER
  const [chartPeriod, setChartPeriod] = useState("monthly");
  const [periodSeries, setPeriodSeries] = useState({});
  const [chartError, setChartError] = useState("");

  const loadPage = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      setDashboard(await getSellerDashboard());
    } catch (error) {
      setLoadError(getApiErrorMessage(error, "Unable to load your dashboard."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPage();
  }, [loadPage]);

  // Weekly and yearly revenue come from the analytics endpoint.
  useEffect(() => {
    if (chartPeriod === "monthly" || periodSeries[chartPeriod]) return;

    let cancelled = false;
    setChartError("");

    getAnalytics(chartPeriod)
      .then((data) => {
        if (!cancelled) {
          setPeriodSeries((current) => ({ ...current, [chartPeriod]: data.series || [] }));
        }
      })
      .catch((error) => {
        if (!cancelled) setChartError(getApiErrorMessage(error, "Unable to load this chart."));
      });

    return () => {
      cancelled = true;
    };
  }, [chartPeriod, periodSeries]);

  if (loading) {
    return (
      <div className="seller-dashboard">
        <SellerLoading label="Loading your dashboard..." />
      </div>
    );
  }

  if (loadError || !dashboard) {
    return (
      <div className="seller-dashboard">
        <SellerError message={loadError || "Unable to load your dashboard."} onRetry={loadPage} />
      </div>
    );
  }

  const byMonth = dashboard.revenue.by_month || [];
  const thisMonth = byMonth[byMonth.length - 1] || { revenue_paise: 0, orders: 0 };
  const lastMonth = byMonth[byMonth.length - 2] || { revenue_paise: 0, orders: 0 };

  const chartSource =
    chartPeriod === "monthly"
      ? byMonth.map((row) => ({ label: row.label, revenue_paise: row.revenue_paise }))
      : periodSeries[chartPeriod] || [];

  const chartData = chartSource.map((row) => ({
    name: row.label,
    revenue: Number(row.revenue_paise || 0) / 100
  }));

  const chartTotal = chartSource.reduce((sum, row) => sum + Number(row.revenue_paise || 0), 0);

  const byStatus = dashboard.orders.by_status || {};

  // STATISTICS

  const stats = [
    {
      title: "Revenue This Month",
      value: formatRupees(thisMonth.revenue_paise),
      change: percentChange(thisMonth.revenue_paise, lastMonth.revenue_paise),
      icon: IndianRupee,
      color: "purple"
    },
    {
      title: "Orders This Month",
      value: String(dashboard.orders.this_month ?? thisMonth.orders),
      change: percentChange(dashboard.orders.this_month ?? thisMonth.orders, dashboard.orders.last_month ?? lastMonth.orders),
      icon: ShoppingBag,
      color: "orange"
    },
    {
      title: "Active Products",
      value: String(dashboard.products.active),
      note: `${dashboard.products.draft} draft`,
      icon: Package,
      color: "pink"
    },
    {
      title: "Low Stock Items",
      value: String(dashboard.low_stock_count),
      note: dashboard.low_stock_count ? "Restock soon" : "All stocked",
      icon: AlertTriangle,
      color: "purple"
    }
  ];

  const attention = [
    {
      label: "New Enquiries",
      count: dashboard.attention.new_messages,
      icon: Mail,
      to: "/seller/inbox",
      className: "pending"
    },
    {
      label: "Reviews to Moderate",
      count: dashboard.attention.pending_reviews,
      icon: Star,
      to: "/seller/reviews",
      className: "processing"
    },
    {
      label: "Open Custom Requests",
      count: dashboard.attention.open_custom_requests,
      icon: Palette,
      to: "/seller/custom-studio",
      className: "shipped"
    },
    {
      label: "Orders to Fulfil",
      count: dashboard.orders.awaiting_action,
      icon: ShoppingBag,
      to: "/seller/orders",
      className: "completed"
    }
  ];

  const monthLabel = new Date().toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", month: "long", year: "numeric" });

  return (
    <div className="seller-dashboard">

      {/* WELCOME BANNER */}

      <section className="seller-welcome-banner">

        <div className="seller-welcome-content">

          <span className="seller-welcome-tag">
            SELLER CONTROL CENTER
          </span>

          <h2>
            Welcome to Your <span>Store!</span>
          </h2>

          <p>
            Manage your products, monitor sales and grow your
            3D printing business with JP Smart Tech Labs.
          </p>

          <button
            className="seller-welcome-btn"
            onClick={() => navigate("/seller/products")}
          >
            Manage Products
            <ArrowUpRight size={17} />
          </button>

        </div>

        <div className="seller-welcome-decoration">

          <div className="seller-decoration-circle circle-one" />

          <div className="seller-decoration-circle circle-two" />

          <div className="seller-decoration-content">
            <Package size={66} strokeWidth={1.2} />
            <span>SELLER</span>
          </div>

        </div>

      </section>


      {/* BUSINESS OVERVIEW */}

      <section className="seller-section">

        <div className="seller-section-heading">

          <div>
            <h2>Business Overview</h2>
            <p>Here&apos;s what&apos;s happening with your store.</p>
          </div>

          <span className="seller-date-label">
            {monthLabel}
          </span>

        </div>


        {/* STATISTICS */}

        <div className="seller-stats-grid">

          {stats.map((stat) => {

            const Icon = stat.icon;

            return (

              <div className="seller-stat-card" key={stat.title}>

                <div className={`seller-stat-icon ${stat.color}`}>
                  <Icon size={22} />
                </div>

                <p>{stat.title}</p>

                <h3>{stat.value}</h3>

                <div className="seller-stat-bottom">

                  {stat.change ? (
                    <>
                      <span className={stat.change.positive ? "positive" : "negative"}>
                        {stat.change.positive ? (
                          <TrendingUp size={14} />
                        ) : (
                          <TrendingDown size={14} />
                        )}
                        {stat.change.text}
                      </span>
                      <small>vs last month</small>
                    </>
                  ) : stat.note ? (
                    <small>{stat.note}</small>
                  ) : (
                    <>
                      <span className="positive">
                        <Minus size={14} />
                      </span>
                      <small>No sales last month</small>
                    </>
                  )}

                </div>

              </div>

            );

          })}

        </div>

      </section>


      {/* SALES AND ORDER SUMMARY */}

      <section className="seller-dashboard-grid">


        {/* SALES OVERVIEW WITH AREA GRAPH */}

        <div className="seller-dashboard-card seller-sales-card">

          <div className="seller-card-heading">

            <div>
              <h3>Sales Overview</h3>
              <p>Revenue from paid orders (excluding tax)</p>
            </div>

            <select
              aria-label="Chart period"
              value={chartPeriod}
              onChange={(e) => setChartPeriod(e.target.value)}
            >
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
              <option value="yearly">Yearly</option>
            </select>

          </div>


          {/* REVENUE */}

          <div className="seller-revenue-highlight">

            <h2>{formatRupees(chartTotal)}</h2>

            <span>
              {chartPeriod === "weekly"
                ? "Last 12 weeks"
                : chartPeriod === "yearly"
                ? "Last 5 years"
                : "Last 12 months"}
            </span>

          </div>


          {/* AREA GRAPH */}

          <div className="seller-area-chart">

            {chartError ? (
              <SellerError message={chartError} />
            ) : chartPeriod !== "monthly" && !periodSeries[chartPeriod] ? (
              <SellerLoading label="Loading chart..." />
            ) : (
              <ResponsiveContainer width="100%" height="100%">

                <AreaChart
                  data={chartData}
                  margin={{
                    top: 12,
                    right: 10,
                    left: 0,
                    bottom: 0
                  }}
                >

                  <defs>

                    <linearGradient
                      id="sellerPurpleGradient"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >

                      <stop
                        offset="0%"
                        stopColor="#1E6BFF"
                        stopOpacity={0.35}
                      />

                      <stop
                        offset="95%"
                        stopColor="#1E6BFF"
                        stopOpacity={0.02}
                      />

                    </linearGradient>

                  </defs>


                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="rgba(148, 163, 184, 0.25)"
                  />


                  <XAxis
                    dataKey="name"
                    axisLine={false}
                    tickLine={false}
                    tick={{
                      fill: "#8593A8",
                      fontSize: 10
                    }}
                    dy={10}
                    minTickGap={12}
                  />


                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{
                      fill: "#8593A8",
                      fontSize: 10
                    }}
                    tickFormatter={(value) =>
                      `₹${value >= 1000 ? `${value / 1000}k` : value}`
                    }
                    width={48}
                  />


                  <Tooltip
                    formatter={(value) => [
                      `₹${Number(value).toLocaleString("en-IN")}`,
                      "Revenue"
                    ]}
                    contentStyle={{
                      borderRadius: "12px",
                      border: "1px solid var(--jp-border)", background: "var(--jp-surface)", color: "var(--jp-text)",
                      boxShadow: "0 5px 20px rgba(23, 24, 28,0.18)",
                      fontSize: "12px"
                    }}
                  />


                  <Area
                    type="monotone"
                    dataKey="revenue"
                    stroke="#1E6BFF"
                    strokeWidth={3}
                    fill="url(#sellerPurpleGradient)"
                    activeDot={{
                      r: 6,
                      fill: "#FFB000",
                      stroke: "#FFFFFF",
                      strokeWidth: 3
                    }}
                    dot={{ r: 3, fill: "#1E6BFF", stroke: "#1E6BFF", strokeWidth: 1 }}
                    animationDuration={900}
                  />

                </AreaChart>

              </ResponsiveContainer>
            )}

          </div>


          <small className="seller-chart-note">
            {chartTotal === 0
              ? "No paid orders in this period yet."
              : "Paid orders, minus discounts and refunds, plus shipping charged."}
          </small>

        </div>


        {/* ORDER SUMMARY */}

        <div className="seller-dashboard-card seller-quick-card">

          <div className="seller-card-heading">

            <div>
              <h3>Order Summary</h3>
              <p>Orders from the last 12 months</p>
            </div>

          </div>


          <div className="seller-order-summary">


            <div className="seller-summary-item">

              <div className="summary-icon pending">
                <Clock size={18} />
              </div>

              <div>
                <strong>{padCount(byStatus.pending)}</strong>
                <span>Pending Orders</span>
              </div>

            </div>


            <div className="seller-summary-item">

              <div className="summary-icon processing">
                <Package size={18} />
              </div>

              <div>
                <strong>{padCount((byStatus.confirmed || 0) + (byStatus.processing || 0))}</strong>
                <span>Confirmed / Processing</span>
              </div>

            </div>


            <div className="seller-summary-item">

              <div className="summary-icon shipped">
                <Truck size={18} />
              </div>

              <div>
                <strong>{padCount(byStatus.shipped)}</strong>
                <span>Shipped Orders</span>
              </div>

            </div>


            <div className="seller-summary-item">

              <div className="summary-icon completed">
                <CheckCircle size={18} />
              </div>

              <div>
                <strong>{padCount(byStatus.delivered)}</strong>
                <span>Delivered Orders</span>
              </div>

            </div>

          </div>

        </div>

      </section>


      {/* NEEDS ATTENTION */}

      <section className="seller-dashboard-grid">

        <div className="seller-dashboard-card seller-quick-card">

          <div className="seller-card-heading">
            <div>
              <h3>Needs Attention</h3>
              <p>Items waiting for you</p>
            </div>
          </div>

          <div className="seller-order-summary">
            {attention.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  type="button"
                  className="seller-summary-item seller-summary-link"
                  key={item.label}
                  onClick={() => navigate(item.to)}
                >
                  <div className={`summary-icon ${item.className}`}>
                    <Icon size={18} />
                  </div>
                  <div>
                    <strong>{padCount(item.count)}</strong>
                    <span>{item.label}</span>
                  </div>
                </button>
              );
            })}
          </div>

        </div>

        <div className="seller-dashboard-card seller-quick-card">

          <div className="seller-card-heading">
            <div>
              <h3>Low Stock</h3>
              <p>Active products at or below their alert level</p>
            </div>

            <button
              className="seller-view-all"
              onClick={() => navigate("/seller/inventory")}
            >
              Inventory
              <ArrowUpRight size={15} />
            </button>
          </div>

          {dashboard.low_stock.length ? (
            <ul className="seller-low-stock-list">
              {dashboard.low_stock.map((item) => (
                <li key={item.id}>
                  <div>
                    <strong>{item.name}</strong>
                    <span>Product ID: {item.sku}</span>
                  </div>
                  <b className={item.available <= 0 ? "empty" : "low"}>
                    {item.has_record ? `${Math.max(item.available, 0)} left` : "No stock added"}
                  </b>
                </li>
              ))}
            </ul>
          ) : (
            <p className="seller-chart-note">All active products are above their alert level.</p>
          )}

        </div>

      </section>


      {/* RECENT ORDERS */}

      <section className="seller-dashboard-card seller-recent-orders">

        <div className="seller-card-heading">

          <div>
            <h3>Recent Orders</h3>
            <p>Keep track of your latest customer orders.</p>
          </div>

          <button
            className="seller-view-all"
            onClick={() => navigate("/seller/orders")}
          >
            View All
            <ArrowUpRight size={15} />
          </button>

        </div>


        <div className="seller-table-wrapper">

          <table className="seller-orders-table">

            <thead>

              <tr>
                <th>Order No.</th>
                <th>Customer</th>
                <th>Items</th>
                <th>Date</th>
                <th>Amount</th>
                <th>Status</th>
              </tr>

            </thead>


            <tbody>

              {dashboard.recent_orders.map((order) => {

                const display = STATUS_DISPLAY[order.status] || STATUS_DISPLAY.pending;
                const StatusIcon = display.icon;

                return (

                  <tr key={order.id}>

                    <td className="seller-order-id">
                      #{order.order_number}
                    </td>

                    <td>{order.customer}</td>

                    <td>{order.items} item(s)</td>

                    <td>{formatDate(order.placed_at)}</td>

                    <td className="seller-order-amount">
                      {formatRupees(order.total_paise, { decimals: true })}
                    </td>

                    <td>

                      <span className={`seller-status ${display.className}`}>

                        <StatusIcon size={13} />

                        {display.label}

                      </span>

                    </td>

                  </tr>

                );

              })}

              {dashboard.recent_orders.length === 0 && (
                <tr>
                  <td colSpan="6" className="seller-chart-note">
                    No orders yet. They will appear here as customers buy from your shop.
                  </td>
                </tr>
              )}

            </tbody>

          </table>

        </div>

      </section>

    </div>
  );
};

export default SellerDashboard;
