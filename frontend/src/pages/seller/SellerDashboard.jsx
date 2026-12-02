
import { useState } from "react";

import {
  IndianRupee,
  ShoppingBag,
  Package,
  Users,
  TrendingUp,
  TrendingDown,
  ArrowUpRight,
  Clock,
  CheckCircle,
  Truck,
  AlertCircle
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

const SellerDashboard = () => {

  // CHART FILTER

  const [chartPeriod, setChartPeriod] = useState("monthly");

  // SAMPLE SALES DATA

  const salesData = {
    weekly: [
      { name: "Mon", revenue: 4200 },
      { name: "Tue", revenue: 6500 },
      { name: "Wed", revenue: 5100 },
      { name: "Thu", revenue: 8500 },
      { name: "Fri", revenue: 7200 },
      { name: "Sat", revenue: 10500 },
      { name: "Sun", revenue: 9200 }
    ],

    monthly: [
      { name: "Jan", revenue: 18000 },
      { name: "Feb", revenue: 24000 },
      { name: "Mar", revenue: 21000 },
      { name: "Apr", revenue: 32000 },
      { name: "May", revenue: 28000 },
      { name: "Jun", revenue: 39000 },
      { name: "Jul", revenue: 35000 },
      { name: "Aug", revenue: 42000 },
      { name: "Sep", revenue: 38000 },
      { name: "Oct", revenue: 47000 },
      { name: "Nov", revenue: 52000 },
      { name: "Dec", revenue: 49000 }
    ],

    yearly: [
      { name: "2022", revenue: 180000 },
      { name: "2023", revenue: 290000 },
      { name: "2024", revenue: 410000 },
      { name: "2025", revenue: 520000 },
      { name: "2026", revenue: 680000 }
    ]
  };

  // STATISTICS

  const stats = [
    {
      title: "Total Revenue",
      value: "₹1,24,500",
      change: "+12.5%",
      positive: true,
      icon: IndianRupee,
      color: "purple"
    },
    {
      title: "Total Orders",
      value: "156",
      change: "+8.2%",
      positive: true,
      icon: ShoppingBag,
      color: "orange"
    },
    {
      title: "Active Products",
      value: "48",
      change: "+4.5%",
      positive: true,
      icon: Package,
      color: "pink"
    },
    {
      title: "Customers",
      value: "92",
      change: "-2.1%",
      positive: false,
      icon: Users,
      color: "purple"
    }
  ];

  // RECENT ORDERS

  const orders = [
    {
      id: "#JP1001",
      customer: "Arun Kumar",
      product: "Custom 3D Printed Model",
      date: "29 Nov 2026",
      amount: "₹2,500",
      status: "Processing"
    },
    {
      id: "#JP1002",
      customer: "Priya S",
      product: "PLA Filament - White",
      date: "29 Nov 2026",
      amount: "₹850",
      status: "Completed"
    },
    {
      id: "#JP1003",
      customer: "Rahul M",
      product: "PETG Filament - Black",
      date: "28 Nov 2026",
      amount: "₹1,200",
      status: "Pending"
    },
    {
      id: "#JP1004",
      customer: "Karthik R",
      product: "Custom Studio Printing",
      date: "28 Nov 2026",
      amount: "₹3,400",
      status: "Shipped"
    }
  ];

  const statusIcon = {
    Processing: Clock,
    Completed: CheckCircle,
    Pending: AlertCircle,
    Shipped: Truck
  };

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
            onClick={() =>
              window.location.assign("/seller/products")
            }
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
            <p>Here's what's happening with your store.</p>
          </div>

          <span className="seller-date-label">
            November 2026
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

                  <span className={stat.positive ? "positive" : "negative"}>

                    {stat.positive ? (
                      <TrendingUp size={14} />
                    ) : (
                      <TrendingDown size={14} />
                    )}

                    {stat.change}

                  </span>

                  <small>vs last month</small>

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
              <p>Track your store revenue performance</p>
            </div>

            <select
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

            <h2>₹1,24,500</h2>

            <span>
              <TrendingUp size={14} />
              12.5%
            </span>

          </div>


          {/* AREA GRAPH */}

          <div className="seller-area-chart">

            <ResponsiveContainer width="100%" height="100%">

              <AreaChart
                data={salesData[chartPeriod]}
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
                      stopColor="#542177"
                      stopOpacity={0.35}
                    />

                    <stop
                      offset="95%"
                      stopColor="#542177"
                      stopOpacity={0.02}
                    />

                  </linearGradient>

                </defs>


                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#EDE4F0"
                />


                <XAxis
                  dataKey="name"
                  axisLine={false}
                  tickLine={false}
                  tick={{
                    fill: "#96859F",
                    fontSize: 10
                  }}
                  dy={10}
                  minTickGap={12}
                />


                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{
                    fill: "#96859F",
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
                    border: "1px solid #EDE4F0",
                    boxShadow: "0 5px 20px rgba(84,33,119,0.12)",
                    fontSize: "12px"
                  }}
                />


                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="#542177"
                  strokeWidth={3}
                  fill="url(#sellerPurpleGradient)"
                  activeDot={{
                    r: 6,
                    fill: "#FFA239",
                    stroke: "#FFFFFF",
                    strokeWidth: 3
                  }}
                  dot={false}
                  animationDuration={900}
                />

              </AreaChart>

            </ResponsiveContainer>

          </div>


          <small className="seller-chart-note">
            Illustrative sample revenue data. Actual figures will
            be connected to the backend.
          </small>

        </div>


        {/* ORDER SUMMARY */}

        <div className="seller-dashboard-card seller-quick-card">

          <div className="seller-card-heading">

            <div>
              <h3>Order Summary</h3>
              <p>Current order status</p>
            </div>

          </div>


          <div className="seller-order-summary">


            <div className="seller-summary-item">

              <div className="summary-icon pending">
                <Clock size={18} />
              </div>

              <div>
                <strong>12</strong>
                <span>Pending Orders</span>
              </div>

            </div>


            <div className="seller-summary-item">

              <div className="summary-icon processing">
                <Package size={18} />
              </div>

              <div>
                <strong>08</strong>
                <span>Processing Orders</span>
              </div>

            </div>


            <div className="seller-summary-item">

              <div className="summary-icon shipped">
                <Truck size={18} />
              </div>

              <div>
                <strong>06</strong>
                <span>Shipped Orders</span>
              </div>

            </div>


            <div className="seller-summary-item">

              <div className="summary-icon completed">
                <CheckCircle size={18} />
              </div>

              <div>
                <strong>130</strong>
                <span>Completed Orders</span>
              </div>

            </div>

          </div>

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
            onClick={() =>
              window.location.assign("/seller/orders")
            }
          >
            View All
            <ArrowUpRight size={15} />
          </button>

        </div>


        <div className="seller-table-wrapper">

          <table className="seller-orders-table">

            <thead>

              <tr>
                <th>Order ID</th>
                <th>Customer</th>
                <th>Product</th>
                <th>Date</th>
                <th>Amount</th>
                <th>Status</th>
              </tr>

            </thead>


            <tbody>

              {orders.map((order) => {

                const StatusIcon = statusIcon[order.status];

                return (

                  <tr key={order.id}>

                    <td className="seller-order-id">
                      {order.id}
                    </td>

                    <td>{order.customer}</td>

                    <td>{order.product}</td>

                    <td>{order.date}</td>

                    <td className="seller-order-amount">
                      {order.amount}
                    </td>

                    <td>

                      <span
                        className={`seller-status ${order.status.toLowerCase()}`}
                      >

                        <StatusIcon size={13} />

                        {order.status}

                      </span>

                    </td>

                  </tr>

                );

              })}

            </tbody>

          </table>

        </div>

      </section>

    </div>
  );
};

export default SellerDashboard;

