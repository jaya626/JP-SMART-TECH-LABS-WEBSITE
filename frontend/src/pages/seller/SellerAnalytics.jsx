
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { safeCell } from "../../utils/csv";

import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  CircleDollarSign,
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  Image,
  Package,
  Plus,
  Receipt,
  Search,
  Trash2,
  TrendingUp,
  Wallet,
  X,
} from "lucide-react";

// Export libraries are large and only needed when a report is exported, so
// they are downloaded on first use instead of with the page.
const loadXlsx = () => import("xlsx");
const loadJsZip = () => import("jszip").then((m) => m.default);
const loadHtml2Canvas = () => import("html2canvas").then((m) => m.default);
const loadJsPdf = () => import("jspdf").then((m) => m.default);

import "../../styles/seller/seller-analytics.css";
import {
  getAnalytics,
  createExpense,
  updateExpense,
  deleteExpense as removeExpense,
  updateSellerProduct,
} from "../../services/sellerService";
import { getApiErrorMessage } from "../../services/api";
import { formatDate as formatDateTime, titleCase } from "../../utils/sellerFormat";
import { SellerError, SellerLoading } from "../../components/seller/SellerState";

const money = (value) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(value || 0));

const number = (value) =>
  new Intl.NumberFormat("en-IN").format(Number(value || 0));

const downloadBlob = (blob, filename) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();

  URL.revokeObjectURL(url);
};

const downloadText = (content, filename, type = "text/plain") => {
  downloadBlob(
    new Blob([content], { type: `${type};charset=utf-8;` }),
    filename
  );
};

const csvValue = (value) => {
  const text = safeCell(value);
  return `"${text.replace(/"/g, '""')}"`;
};

const rowsToCSV = (rows) => {
  if (!rows.length) return "No records";

  const headers = Object.keys(rows[0]);

  return [
    headers.map(csvValue).join(","),
    ...rows.map((row) =>
      headers.map((header) => csvValue(row[header])).join(",")
    ),
  ].join("\n");
};

const downloadName = (extension) => {
  const date = new Date().toISOString().slice(0, 10);
  return `JP-Smart-Tech-Labs-Analytics-${date}.${extension}`;
};

const EXPENSE_CATEGORIES = [
  "Raw Materials", "Rent", "Utilities", "Salaries", "Marketing", "Shipping",
  "Equipment", "Maintenance", "Software", "Packaging", "Taxes & Fees", "Other",
];

// Raw material purchases become stock (counted through cost of goods).
const INVENTORY_CATEGORY = "Raw Materials";

const rupees = (paise) => Number(paise || 0) / 100;
const shortDate = (value) => (value ? formatDateTime(value) : "—");

const chartPalette = [
  "#1E6BFF",
  "#19B5FE",
  "#FFB000",
  "#8B5CF6",
  "#20965B",
  "#D8894A",
];

// Donut legend drawn below the chart, so long names wrap instead of
// overlapping the ring.
const DonutLegend = ({ items, nameKey, valueKey }) => (
  <ul className="analytics-donut-legend">
    {items.map((item, index) => (
      <li key={`${item[nameKey]}-${index}`}>
        <span
          className="analytics-donut-swatch"
          style={{ background: chartPalette[index % chartPalette.length] }}
          aria-hidden="true"
        />
        <span className="analytics-donut-name" title={item[nameKey]}>
          {item[nameKey]}
        </span>
        <strong>{money(item[valueKey])}</strong>
      </li>
    ))}
  </ul>
);

const formatPeriod = (period) => {
  if (period === "Weekly") return "Last 12 weeks";
  if (period === "Yearly") return "Last 5 years";
  return "Last 12 months";
};

const emptyExpenseForm = () => ({
  title: "",
  category: "Utilities",
  amount: "",
  date: new Date().toISOString().slice(0, 10),
  paymentMethod: "UPI",
  vendor: "",
  description: "",
});

// API expense -> the shape this page shows (rupees)
const toViewExpense = (expense) => ({
  id: expense.id,
  ref: `EXP-${expense.id.slice(0, 6).toUpperCase()}`,
  title: expense.description,
  category: expense.category,
  amount: rupees(expense.amount_paise),
  date: expense.expense_date,
  paymentMethod: expense.payment_method || "",
  vendor: expense.vendor || "",
  description: expense.notes || "",
  type: expense.category === INVENTORY_CATEGORY ? "Inventory Purchase" : "Operating Expense",
});

export default function SellerAnalytics() {
  const reportRef = useRef(null);

  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);

  const [period, setPeriod] = useState("Monthly");
  const [searchTerm, setSearchTerm] = useState("");
  const [expenseFilter, setExpenseFilter] = useState("All");

  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [costModalOpen, setCostModalOpen] = useState(false);

  const [editingExpense, setEditingExpense] = useState(null);
  const [editingProduct, setEditingProduct] = useState(null);

  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [notice, setNotice] = useState("");

  const [expenseForm, setExpenseForm] = useState(emptyExpenseForm);

  const [costForm, setCostForm] = useState({ costPrice: "" });

  const loadAnalytics = useCallback(async (selected) => {
    const data = await getAnalytics(selected.toLowerCase());
    setAnalytics(data);
  }, []);

  const loadPage = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      await loadAnalytics(period);
    } catch (error) {
      const message = getApiErrorMessage(error, "Unable to load sales and analytics.");
      setLoadError(message);
      setNotice(message);
    } finally {
      setLoading(false);
    }
  }, [loadAnalytics, period]);

  useEffect(() => {
    loadPage();
  }, [loadPage]);

  // Reload after a change without showing the full-page loader.
  const refresh = async () => {
    try {
      await loadAnalytics(period);
    } catch (error) {
      setNotice(getApiErrorMessage(error, "Unable to refresh the figures."));
    }
  };

  const totals = analytics?.totals || {};
  const expenses = useMemo(() => (analytics?.expenses || []).map(toViewExpense), [analytics]);

  /*
  |--------------------------------------------------------------------------
  | FINANCIAL CALCULATIONS (rupees)
  |--------------------------------------------------------------------------
  */

  // Gross revenue = item sales + shipping charged (tax excluded).
  const grossRevenue = rupees(Number(totals.gross_sales_paise || 0) + Number(totals.shipping_paise || 0));
  const totalUnitsSold = Number(totals.units || 0);
  const totalDiscounts = rupees(totals.discount_paise);
  const totalRefunds = rupees(totals.refunds_paise);
  const netSales = grossRevenue - totalDiscounts - totalRefunds;
  const costOfGoodsSold = rupees(totals.cost_paise);

  const operatingExpenses = expenses
    .filter((expense) => expense.type === "Operating Expense")
    .reduce((total, expense) => total + Number(expense.amount), 0);

  const inventoryPurchases = expenses
    .filter((expense) => expense.type === "Inventory Purchase")
    .reduce((total, expense) => total + Number(expense.amount), 0);

  const grossProfit = netSales - costOfGoodsSold;
  const netProfit = grossProfit - operatingExpenses;

  const profitMargin = netSales > 0 ? (netProfit / netSales) * 100 : 0;

  const totalExpenseOutflow = operatingExpenses + inventoryPurchases;

  // Every non-archived product, with what it sold in this period.
  const products = useMemo(() => {
    const sold = Object.fromEntries(
      (analytics?.products || []).map((item) => [item.product_id || item.name, item])
    );

    const rows = (analytics?.catalogue || []).map((product) => {
      const performance = sold[product.id];
      return {
        id: product.id,
        sku: product.sku || "",
        name: product.name,
        category: product.category || "—",
        unitsSold: performance?.units || 0,
        sellingPrice: rupees(product.price_paise),
        revenue: rupees(performance?.revenue_paise),
        cost: product.cost_price_paise == null ? null : rupees(product.cost_price_paise),
      };
    });

    // Products sold in the period but since archived or deleted.
    (analytics?.products || [])
      .filter((item) => !rows.some((row) => row.id === item.product_id))
      .forEach((item) => {
        rows.push({
          id: item.product_id || item.name,
          sku: item.sku || "",
          name: item.name,
          category: item.category || "—",
          unitsSold: item.units,
          sellingPrice: item.units ? rupees(item.revenue_paise) / item.units : 0,
          revenue: rupees(item.revenue_paise),
          cost: item.cost_known && item.units ? rupees(item.cost_paise) / item.units : null,
          removed: true,
        });
      });

    return rows.sort((a, b) => b.revenue - a.revenue || a.name.localeCompare(b.name));
  }, [analytics]);

  const salesRecords = (analytics?.sales || []).map((order) => ({
    orderId: order.order_number,
    orderDate: shortDate(order.placed_at),
    customer: titleCase(order.status),
    product: `${order.units} item(s)`,
    category: "—",
    quantity: order.units,
    unitPrice: rupees(order.subtotal_paise),
    grossAmount: rupees(order.subtotal_paise + order.shipping_paise),
  }));

  const discountRecords = (analytics?.sales || [])
    .filter((order) => order.discount_paise > 0)
    .map((order) => ({
      discountId: `DIS-${order.order_number}`,
      orderId: order.order_number,
      couponCode: "—",
      date: shortDate(order.placed_at),
      discountType: "Coupon / Promotion",
      amount: rupees(order.discount_paise),
      status: "Applied",
    }));

  const refundRecords = (analytics?.refunds || []).map((refund) => ({
    refundId: `REF-${refund.id.slice(0, 8).toUpperCase()}`,
    orderId: refund.order_number || "—",
    product: "—",
    orderDate: shortDate(refund.order_date),
    returnDate: shortDate(refund.processed_at),
    reason: refund.reason || "—",
    evidence: "—",
    refundAmount: rupees(refund.amount_paise),
    paymentMethod: refund.payment_method ? titleCase(refund.payment_method) : "—",
    status: "Refunded",
  }));

  const paymentRecords = (analytics?.sales || []).map((order) => ({
    transactionId: order.order_number,
    orderId: order.order_number,
    date: shortDate(order.placed_at),
    product: `${order.units} item(s)`,
    paymentMethod: "Razorpay",
    grossAmount: rupees(order.subtotal_paise + order.shipping_paise + order.tax_paise),
    discount: rupees(order.discount_paise),
    paidAmount: rupees(order.total_paise),
    status: "Paid",
  }));

  const productReport = products.map((product) => {
    const cogs = product.cost == null ? 0 : product.unitsSold * product.cost;

    return {
      productId: product.sku || product.id,
      id: product.id,
      product: product.name,
      category: product.category,
      unitsSold: product.unitsSold,
      unitPrice: product.sellingPrice,
      grossRevenue: product.revenue,
      discounts: 0,
      refunds: 0,
      netSales: product.revenue,
      materialCostPerUnit: product.cost ?? 0,
      costKnown: product.cost != null,
      totalCOGS: cogs,
      grossProfit: product.revenue - cogs,
    };
  });

  const cogsRecords = productReport
    .filter((record) => record.unitsSold > 0)
    .map((record) => ({
      productId: record.productId,
      product: record.product,
      category: record.category,
      quantitySold: record.unitsSold,
      materialCostPerUnit: record.materialCostPerUnit,
      totalCOGS: record.totalCOGS,
      costPriceSet: record.costKnown ? "Yes" : "No",
    }));

  const operatingExpenseRecords = expenses
    .filter((expense) => expense.type === "Operating Expense")
    .map((expense) => ({ ...expense, id: expense.ref }));

  const inventoryPurchaseRecords = expenses
    .filter((expense) => expense.type === "Inventory Purchase")
    .map((expense) => ({
      purchaseId: expense.ref,
      date: expense.date,
      item: expense.title,
      category: expense.category,
      supplier: expense.vendor,
      amount: expense.amount,
      paymentMethod: expense.paymentMethod,
      description: expense.description,
    }));

  const summaryRecords = [
    { metric: "Period", amount: formatPeriod(period) },
    { metric: "Orders", amount: Number(totals.orders || 0) },
    { metric: "Gross Revenue", amount: grossRevenue },
    { metric: "Discounts", amount: totalDiscounts },
    { metric: "Refunds", amount: totalRefunds },
    { metric: "Net Sales", amount: netSales },
    { metric: "Tax Collected (not income)", amount: rupees(totals.tax_paise) },
    { metric: "Cost of Goods Sold", amount: costOfGoodsSold },
    { metric: "Gross Profit", amount: grossProfit },
    { metric: "Operating Expenses", amount: operatingExpenses },
    { metric: "Inventory Purchases", amount: inventoryPurchases },
    { metric: "Net Profit", amount: netProfit },
    { metric: "Profit Margin (%)", amount: Number(profitMargin.toFixed(2)) },
  ];

  const grossRevenueRecords = salesRecords;

  const netSalesRecords = productReport
    .filter((record) => record.unitsSold > 0)
    .map((record) => ({
      productId: record.productId,
      product: record.product,
      grossRevenue: record.grossRevenue,
      netSales: record.netSales,
    }));

  const grossProfitRecords = productReport
    .filter((record) => record.unitsSold > 0)
    .map((record) => ({
      productId: record.productId,
      product: record.product,
      netSales: record.netSales,
      costOfGoodsSold: record.totalCOGS,
      grossProfit: record.grossProfit,
    }));

  const netProfitRecords = [
    {
      description: "Gross Profit",
      amount: grossProfit,
      calculation: "Net Sales - Cost of Goods Sold",
    },
    {
      description: "Operating Expenses",
      amount: operatingExpenses,
      calculation: "Total operating expenses",
    },
    {
      description: "Net Profit",
      amount: netProfit,
      calculation: "Gross Profit - Operating Expenses",
    },
    {
      description: "Profit Margin (%)",
      amount: Number(profitMargin.toFixed(2)),
      calculation: "Net Profit / Net Sales x 100",
    },
  ];

  const reportTables = {
    "Dashboard Summary": summaryRecords,
    "Gross Revenue": grossRevenueRecords,
    Discounts: discountRecords,
    Refunds: refundRecords,
    "Net Sales": netSalesRecords,
    "COGS Details": cogsRecords,
    "Operating Expenses": operatingExpenseRecords,
    "Inventory Purchases": inventoryPurchaseRecords,
    "Gross Profit": grossProfitRecords,
    "Net Profit": netProfitRecords,
    // Export columns only: drop the internal id and costKnown flag.
    "Product Performance": productReport.map((row) => {
      const record = { ...row };
      delete record.id;
      delete record.costKnown;
      return record;
    }),
    "Payment Transactions": paymentRecords,
  };

  /*
  |--------------------------------------------------------------------------
  | CHART DATA
  |--------------------------------------------------------------------------
  */

  const selectedChartData = (analytics?.series || []).map((row) => ({
    name: row.label,
    revenue: rupees(row.revenue_paise),
    expenses: rupees(row.expenses_paise),
  }));

  const expenseBreakdown = (analytics?.expense_by_category || [])
    .filter((item) => item.category !== INVENTORY_CATEGORY)
    .map((item) => ({ name: item.category, value: rupees(item.amount_paise) }))
    .filter((item) => item.value > 0);

  const filteredExpenses = expenses.filter((expense) => {
    const matchesSearch = [
      expense.title,
      expense.category,
      expense.vendor,
      expense.ref,
    ]
      .join(" ")
      .toLowerCase()
      .includes(searchTerm.toLowerCase());

    const matchesFilter =
      expenseFilter === "All" || expense.type === expenseFilter;

    return matchesSearch && matchesFilter;
  });

  /*
  |--------------------------------------------------------------------------
  | EXPENSE MANAGEMENT
  |--------------------------------------------------------------------------
  */

  const openAddExpense = () => {
    setEditingExpense(null);
    setExpenseForm(emptyExpenseForm());
    setExpenseModalOpen(true);
  };

  const openEditExpense = (expense) => {
    setEditingExpense(expense);
    setExpenseForm({
      title: expense.title,
      category: expense.category,
      amount: expense.amount,
      date: expense.date,
      paymentMethod: expense.paymentMethod,
      vendor: expense.vendor,
      description: expense.description,
    });

    setExpenseModalOpen(true);
  };

  const saveExpense = async (event) => {
    event.preventDefault();

    const amount = Number(expenseForm.amount);

    if (expenseForm.title.trim().length < 2 || !Number.isFinite(amount) || amount <= 0) {
      setNotice("Please enter a valid expense title and amount.");
      return;
    }

    if (!expenseForm.date) {
      setNotice("Please choose the expense date.");
      return;
    }

    const body = {
      category: expenseForm.category,
      description: expenseForm.title.trim(),
      amountPaise: Math.round(amount * 100),
      expenseDate: expenseForm.date,
      paymentMethod: expenseForm.paymentMethod || "",
      vendor: expenseForm.vendor.trim(),
      notes: expenseForm.description.trim(),
    };

    setSaving(true);
    try {
      if (editingExpense) {
        await updateExpense(editingExpense.id, body);
        setNotice("Expense updated successfully.");
      } else {
        await createExpense(body);
        setNotice("Expense added successfully.");
      }
      setExpenseModalOpen(false);
      await refresh();
    } catch (error) {
      setNotice(getApiErrorMessage(error, "Unable to save the expense."));
    } finally {
      setSaving(false);
    }
  };

  const deleteExpense = async (id) => {
    if (!window.confirm("Are you sure you want to delete this expense?")) {
      return;
    }

    setSaving(true);
    try {
      await removeExpense(id);
      setNotice("Expense deleted.");
      await refresh();
    } catch (error) {
      setNotice(getApiErrorMessage(error, "Unable to delete the expense."));
    } finally {
      setSaving(false);
    }
  };

  /*
  |--------------------------------------------------------------------------
  | PRODUCT COST MANAGEMENT
  |--------------------------------------------------------------------------
  */

  const openCostEditor = (product) => {
    if (!product || product.removed) {
      setNotice("This product is no longer in your catalogue.");
      return;
    }

    if (analytics && analytics.cost_prices_available === false) {
      setNotice("Cost prices can be saved after the database update (migration 033) is applied.");
      return;
    }

    setEditingProduct(product);
    setCostForm({ costPrice: product.cost ?? "" });
    setCostModalOpen(true);
  };

  const saveProductCost = async (event) => {
    event.preventDefault();

    const cost = costForm.costPrice === "" ? null : Number(costForm.costPrice);

    if (cost !== null && (!Number.isFinite(cost) || cost < 0)) {
      setNotice("Product costs cannot be negative.");
      return;
    }

    setSaving(true);
    try {
      await updateSellerProduct(editingProduct.id, {
        costPricePaise: cost === null ? null : Math.round(cost * 100),
      });
      setCostModalOpen(false);
      setNotice("Product cost updated. Financial calculations refreshed.");
      await refresh();
    } catch (error) {
      setNotice(getApiErrorMessage(error, "Unable to save the product cost."));
    } finally {
      setSaving(false);
    }
  };

  /*
  |--------------------------------------------------------------------------
  | EXCEL EXPORT
  |--------------------------------------------------------------------------
  */

  const exportExcel = async () => {
    try {
      const XLSX = await loadXlsx();
      const workbook = XLSX.utils.book_new();

      Object.entries(reportTables).forEach(([sheetName, rows]) => {
        const worksheet = XLSX.utils.json_to_sheet(rows);

        worksheet["!cols"] = rows.length
          ? Object.keys(rows[0]).map((key) => ({
              wch: Math.min(Math.max(key.length + 5, 15), 35),
            }))
          : [];

        XLSX.utils.book_append_sheet(
          workbook,
          worksheet,
          sheetName.slice(0, 31)
        );
      });

      XLSX.writeFile(workbook, downloadName("xlsx"));
      setNotice("Excel report downloaded.");
    } catch (error) {
      console.error("Excel export failed:", error);
      setNotice("Unable to export Excel report.");
    }
  };

  /*
  |--------------------------------------------------------------------------
  | CSV EXPORT
  |--------------------------------------------------------------------------
  */

  const exportCSV = async () => {
    try {
      const JSZip = await loadJsZip();
      const zip = new JSZip();

      Object.entries(reportTables).forEach(([name, rows]) => {
        zip.file(`${name.replace(/[^a-z0-9]/gi, "-")}.csv`, rowsToCSV(rows));
      });

      const blob = await zip.generateAsync({ type: "blob" });

      downloadBlob(
        blob,
        downloadName("zip")
      );

      setNotice("CSV report ZIP downloaded.");
    } catch (error) {
      console.error("CSV export failed:", error);
      setNotice("Unable to export CSV reports.");
    }
  };

  /*
  |--------------------------------------------------------------------------
  | TEXT EXPORT
  |--------------------------------------------------------------------------
  */

  const exportTXT = () => {
    const lines = [
      "JP SMART TECH LABS",
      "SALES AND FINANCIAL ANALYTICS REPORT",
      `Generated: ${new Date().toLocaleString("en-IN")}`,
      "",
      `Period: ${formatPeriod(period)}`,
      "Figures cover paid, non-cancelled orders. Amounts in INR.",
      "",
      "============================================================",
      "",
    ];

    Object.entries(reportTables).forEach(([name, rows]) => {
      lines.push(name.toUpperCase());
      lines.push("-".repeat(65));

      if (!rows.length) {
        lines.push("No records");
      } else {
        const headers = Object.keys(rows[0]);

        lines.push(headers.join(" | "));

        rows.forEach((row) => {
          lines.push(headers.map((header) => row[header] ?? "").join(" | "));
        });
      }

      lines.push("");
      lines.push("");
    });

    lines.push("ACCOUNTING NOTE");
    lines.push(
      "COGS includes material and production costs for units sold."
    );
    lines.push(
      "Inventory purchases are shown separately and are not deducted again from net profit."
    );

    downloadText(lines.join("\n"), downloadName("txt"));
    setNotice("Text report downloaded.");
  };

  /*
  |--------------------------------------------------------------------------
  | FULL PAGE IMAGE EXPORT
  |--------------------------------------------------------------------------
  */

  const captureReport = async () => {
    if (!reportRef.current) {
      throw new Error("Report content was not found.");
    }

    await document.fonts.ready;

    const html2canvas = await loadHtml2Canvas();
    const canvas = await html2canvas(reportRef.current, {
      scale: 1.5,
      useCORS: true,
      backgroundColor: "#ffffff",
      logging: false,
      windowWidth: Math.max(
        document.documentElement.clientWidth,
        reportRef.current.scrollWidth
      ),
      onclone: (clonedDocument) => {
        const report = clonedDocument.querySelector(
          ".analytics-export-root"
        );

        if (report) {
          report.style.width = "1500px";
          report.style.maxWidth = "none";
          report.style.padding = "25px";
          report.style.background = "#ffffff";
        }

        clonedDocument
          .querySelectorAll(".analytics-table-wrap")
          .forEach((element) => {
            element.style.overflow = "visible";
            element.style.width = "100%";
          });

        clonedDocument
          .querySelectorAll(".analytics-table")
          .forEach((element) => {
            element.style.width = "100%";
            element.style.minWidth = "950px";
          });

        clonedDocument
          .querySelectorAll(".analytics-no-export")
          .forEach((element) => {
            element.style.display = "none";
          });
      },
    });

    return canvas;
  };

  const exportImage = async () => {
    setExporting(true);

    try {
      const canvas = await captureReport();
      const imageData = canvas.toDataURL("image/png");

      const response = await fetch(imageData);
      const blob = await response.blob();

      downloadBlob(blob, downloadName("png"));
      setNotice("Full analytics image downloaded.");
    } catch (error) {
      console.error("Image export failed:", error);
      setNotice("Image export failed. Try exporting the PDF instead.");
    } finally {
      setExporting(false);
      setExportMenuOpen(false);
    }
  };

  /*
  |--------------------------------------------------------------------------
  | PDF EXPORT
  |--------------------------------------------------------------------------
  */

  const exportPDF = async () => {
    setExporting(true);

    try {
      const canvas = await captureReport();

      const jsPDF = await loadJsPdf();
      const pdf = new jsPDF({
        orientation: "landscape",
        unit: "mm",
        format: "a4",
        compress: true,
      });

      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();

      const imageWidth = canvas.width;
      const imageHeight = canvas.height;

      const pageHeightPixels = Math.floor(
        (imageWidth * pageHeight) / pageWidth
      );

      const pageCanvas = document.createElement("canvas");
      const context = pageCanvas.getContext("2d");

      pageCanvas.width = imageWidth;
      pageCanvas.height = pageHeightPixels;

      let position = 0;
      let pageNumber = 0;

      while (position < imageHeight) {
        const currentHeight = Math.min(
          pageHeightPixels,
          imageHeight - position
        );

        pageCanvas.height = currentHeight;

        context.clearRect(0, 0, pageCanvas.width, pageCanvas.height);

        context.drawImage(
          canvas,
          0,
          position,
          imageWidth,
          currentHeight,
          0,
          0,
          imageWidth,
          currentHeight
        );

        const pageImage = pageCanvas.toDataURL("image/jpeg", 0.88);

        if (pageNumber > 0) {
          pdf.addPage();
        }

        const renderedHeight =
          (currentHeight * pageWidth) / imageWidth;

        pdf.addImage(
          pageImage,
          "JPEG",
          0,
          0,
          pageWidth,
          renderedHeight,
          undefined,
          "FAST"
        );

        position += currentHeight;
        pageNumber += 1;
      }

      pdf.save(downloadName("pdf"));
      setNotice("Complete PDF report downloaded.");
    } catch (error) {
      console.error("PDF export failed:", error);
      setNotice("PDF export failed. Please try again.");
    } finally {
      setExporting(false);
      setExportMenuOpen(false);
    }
  };

  const handleExport = async (type) => {
    if (exporting) return;

    setExportMenuOpen(false);

    if (type === "pdf" || type === "image") {
      if (type === "pdf") await exportPDF();
      else await exportImage();

      return;
    }

    setExporting(true);

    try {
      if (type === "excel") exportExcel();
      if (type === "csv") await exportCSV();
      if (type === "txt") exportTXT();
    } finally {
      setExporting(false);
    }
  };

  const closeNotice = () => setNotice("");

  /*
  |--------------------------------------------------------------------------
  | RENDER
  |--------------------------------------------------------------------------
  */

  if (!analytics && loading) {
    return (
      <div className="seller-analytics-page">
        <SellerLoading label="Loading sales and analytics..." />
      </div>
    );
  }

  if (!analytics && loadError) {
    return (
      <div className="seller-analytics-page">
        <SellerError message={loadError} onRetry={loadPage} />
      </div>
    );
  }

  return (
    <div className="seller-analytics-page">
      <div className="analytics-export-root" ref={reportRef}>
        {/* PAGE HEADER */}

        <div className="analytics-heading">
          <div>
            <span className="analytics-eyebrow">
              SELLER PERFORMANCE
            </span>

            <h1>Sales & Analytics</h1>

            <p>
              Track revenue, costs, expenses and your store's profitability.
            </p>
          </div>

          <div className="analytics-heading-actions analytics-no-export">
            <div className="analytics-export-dropdown">
              <button
                className="analytics-primary-btn"
                type="button"
                onClick={() => setExportMenuOpen((previous) => !previous)}
                disabled={exporting}
              >
                <Download size={15} />
                {exporting ? "Preparing..." : "Export Report"}
              </button>

              {exportMenuOpen && (
                <div className="analytics-export-menu">
                  <button onClick={() => handleExport("pdf")}>
                    <FileText size={16} />
                    <span>
                      <strong>PDF Report</strong>
                      <small>Full report with charts and tables</small>
                    </span>
                  </button>

                  <button onClick={() => handleExport("excel")}>
                    <FileSpreadsheet size={16} />
                    <span>
                      <strong>Excel Workbook</strong>
                      <small>Multiple detailed worksheets</small>
                    </span>
                  </button>

                  <button onClick={() => handleExport("csv")}>
                    <Receipt size={16} />
                    <span>
                      <strong>CSV Files</strong>
                      <small>All tables in one ZIP file</small>
                    </span>
                  </button>

                  <button onClick={() => handleExport("image")}>
                    <Image size={16} />
                    <span>
                      <strong>Full Page Image</strong>
                      <small>Complete analytics as PNG</small>
                    </span>
                  </button>

                  <button onClick={() => handleExport("txt")}>
                    <FileText size={16} />
                    <span>
                      <strong>Text Report</strong>
                      <small>Readable financial report</small>
                    </span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* DEMO DATA NOTE */}

        <div className="analytics-cost-explanation">
          <AlertCircle size={17} />

          <p>
            <strong>How these figures work:</strong> only paid orders that are
            not cancelled count as sales. Profit uses each product&apos;s cost
            price; set it with the edit button in Product Performance.
            {analytics?.missing_cost_units > 0 &&
              ` ${analytics.missing_cost_units} unit(s) sold have no cost price yet, so profit is overstated.`}
            {analytics?.cost_prices_available === false &&
              " Cost prices and expenses can be saved after the database update (migration 033) is applied."}
          </p>
        </div>

        {/* REPORTING PERIOD */}

        <div className="analytics-period-bar analytics-no-export">
          <div className="analytics-period-label">
            <CalendarDays size={16} />
            Reporting Period
          </div>

          <div className="analytics-period-options">
            {["Weekly", "Monthly", "Yearly"].map((item) => (
              <button
                key={item}
                className={period === item ? "active" : ""}
                onClick={() => setPeriod(item)}
              >
                {item}
              </button>
            ))}
          </div>

          <span className="analytics-period-note">
            {formatPeriod(period)}
          </span>
        </div>

        {/* FINANCIAL OVERVIEW */}

        <section className="analytics-section">
          <div className="analytics-section-heading">
            <div>
              <h2>Financial Overview</h2>
              <p>Your store's financial performance</p>
            </div>

            <span className="analytics-live-label">LIVE DATA</span>
          </div>

          <div className="analytics-financial-grid">
            <div className="analytics-financial-card">
              <div className="analytics-card-top">
                <span>Gross Revenue</span>
                <div className="analytics-metric-icon purple">
                  <Wallet size={18} />
                </div>
              </div>

              <h3>{money(grossRevenue)}</h3>

              <small>
                <ArrowUpRight size={13} />
                Before discounts and refunds
              </small>
            </div>

            <div className="analytics-financial-card">
              <div className="analytics-card-top">
                <span>Net Sales</span>
                <div className="analytics-metric-icon blue">
                  <BarChart3 size={18} />
                </div>
              </div>

              <h3>{money(netSales)}</h3>

              <small>After discounts and refunds</small>
            </div>

            <div className="analytics-financial-card">
              <div className="analytics-card-top">
                <span>Operating Expenses</span>
                <div className="analytics-metric-icon orange">
                  <Receipt size={18} />
                </div>
              </div>

              <h3>{money(operatingExpenses)}</h3>

              <small>Business running expenses</small>
            </div>

            <div
              className={`analytics-financial-card profit-card ${
                netProfit < 0 ? "loss" : ""
              }`}
            >
              <div className="analytics-card-top">
                <span>Net Profit</span>
                <div className="analytics-metric-icon green">
                  <TrendingUp size={18} />
                </div>
              </div>

              <h3>{money(netProfit)}</h3>

              <small>
                <ArrowUpRight size={13} />
                Final operating profit
              </small>
            </div>
          </div>

          <div className="analytics-mini-grid">
            <div className="analytics-mini-card">
              <div className="analytics-mini-icon">
                <Package size={17} />
              </div>
              <div>
                <span>Units Sold</span>
                <strong>{number(totalUnitsSold)}</strong>
              </div>
            </div>

            <div className="analytics-mini-card">
              <div className="analytics-mini-icon">
                <Activity size={17} />
              </div>
              <div>
                <span>Cost of Goods Sold</span>
                <strong>{money(costOfGoodsSold)}</strong>
              </div>
            </div>

            <div className="analytics-mini-card">
              <div className="analytics-mini-icon">
                <CircleDollarSign size={17} />
              </div>
              <div>
                <span>Gross Profit</span>
                <strong>{money(grossProfit)}</strong>
              </div>
            </div>

            <div className="analytics-mini-card">
              <div className="analytics-mini-icon">
                <TrendingUp size={17} />
              </div>
              <div>
                <span>Profit Margin</span>
                <strong>{profitMargin.toFixed(2)}%</strong>
              </div>
            </div>
          </div>
        </section>

        {/* REVENUE CHARTS */}

        <div className="analytics-chart-grid">
          <div className="analytics-panel">
            <div className="analytics-panel-heading">
              <div>
                <h2>Revenue & Expense Trend</h2>
                <p>Revenue and expenses comparison</p>
              </div>

              <span className="analytics-chart-tag">{period}</span>
            </div>

            <div className="analytics-chart">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={selectedChartData}>
                  <defs>
                    <linearGradient id="revenueGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#1E6BFF" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#1E6BFF" stopOpacity={0} />
                    </linearGradient>

                    <linearGradient id="expenseGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#FFB000" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#FFB000" stopOpacity={0} />
                    </linearGradient>
                  </defs>

                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.25)" />

                  <XAxis dataKey="name" tick={{ fontSize: 10 }} />

                  <YAxis
                    tick={{ fontSize: 9 }}
                    tickFormatter={(value) => `₹${value / 1000}k`}
                  />

                  <Tooltip formatter={(value) => money(value)} />
                  <Legend />

                  <Area
                    type="monotone"
                    dataKey="revenue"
                    name="Revenue"
                    stroke="#1E6BFF"
                    fill="url(#revenueGradient)"
                    strokeWidth={2.5}
                  />

                  <Area
                    type="monotone"
                    dataKey="expenses"
                    name="Expenses"
                    stroke="#FFB000"
                    fill="url(#expenseGradient)"
                    strokeWidth={2.5}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="analytics-panel">
            <div className="analytics-panel-heading">
              <div>
                <h2>Product Revenue Mix</h2>
                <p>Revenue by product</p>
              </div>
            </div>

            <div className="analytics-pie-chart">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={productReport}
                    dataKey="grossRevenue"
                    nameKey="product"
                    cx="50%"
                    cy="50%"
                    outerRadius="88%"
                    innerRadius="52%"
                    paddingAngle={3}
                  >
                    {productReport.map((item, index) => (
                      <Cell
                        key={item.productId}
                        fill={chartPalette[index % chartPalette.length]}
                      />
                    ))}
                  </Pie>

                  <Tooltip formatter={(value) => money(value)} />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <DonutLegend
              items={productReport}
              nameKey="product"
              valueKey="grossRevenue"
            />
          </div>
        </div>

        {/* PROFIT AND LOSS */}

        <div className="analytics-panel">
          <div className="analytics-panel-heading">
            <div>
              <h2>Profit & Loss Statement</h2>
              <p>Financial summary and net profit calculation</p>
            </div>
          </div>

          <div className="analytics-pnl-layout">
            <div className="analytics-pnl-list">
              <div className="analytics-pnl-row">
                <span>Gross Revenue</span>
                <strong>{money(grossRevenue)}</strong>
              </div>

              <div className="analytics-pnl-row deduction">
                <span>Less: Discounts</span>
                <strong>- {money(totalDiscounts)}</strong>
              </div>

              <div className="analytics-pnl-row deduction">
                <span>Less: Refunds</span>
                <strong>- {money(totalRefunds)}</strong>
              </div>

              <div className="analytics-pnl-row subtotal">
                <span>Net Sales</span>
                <strong>{money(netSales)}</strong>
              </div>

              <div className="analytics-pnl-row deduction">
                <span>Less: Cost of Goods Sold</span>
                <strong>- {money(costOfGoodsSold)}</strong>
              </div>

              <div className="analytics-pnl-row subtotal">
                <span>Gross Profit</span>
                <strong>{money(grossProfit)}</strong>
              </div>

              <div className="analytics-pnl-row deduction">
                <span>Less: Operating Expenses</span>
                <strong>- {money(operatingExpenses)}</strong>
              </div>

              <div className="analytics-pnl-row final">
                <span>Net Profit</span>
                <strong>{money(netProfit)}</strong>
              </div>
            </div>

            <div className="analytics-profit-summary">
              <span>FINAL NET PROFIT</span>

              <strong>{money(netProfit)}</strong>

              <div className="analytics-profit-track">
                <div
                  style={{
                    width: `${Math.max(0, Math.min(profitMargin, 100))}%`,
                  }}
                />
              </div>

              <p>
                Your net profit margin is {profitMargin.toFixed(2)}% of net
                sales.
              </p>

              <div className="analytics-purchase-note">
                <span>Inventory purchases (tracked separately)</span>
                <strong>{money(inventoryPurchases)}</strong>
              </div>
            </div>
          </div>

          <div className="analytics-cost-explanation">
            <AlertCircle size={17} />

            <p>
              <strong>Accounting treatment:</strong> Cost of Goods Sold
              includes material and production costs for products sold.
              Inventory purchases are tracked separately and are not deducted
              again from net profit. This avoids double-counting material
              costs.
            </p>
          </div>
        </div>

        {/* PRODUCT PERFORMANCE */}

        <div className="analytics-panel">
          <div className="analytics-panel-heading">
            <div>
              <h2>Product Performance & Cost Details</h2>
              <p>Sales performance and per-unit production costs</p>
            </div>
          </div>

          <div className="analytics-table-wrap" tabIndex={0} role="region" aria-label="Report table">
            <table className="analytics-table">
              <thead>
                <tr>
                  <th>PRODUCT</th>
                  <th>UNITS SOLD</th>
                  <th>UNIT PRICE</th>
                  <th>GROSS REVENUE</th>
                  <th>COST / UNIT</th>
                  <th>TOTAL COGS</th>
                  <th>GROSS PROFIT</th>
                  <th className="analytics-no-export">EDIT COST</th>
                </tr>
              </thead>

              <tbody>
                {productReport.map((product) => (
                  <tr key={product.productId}>
                    <td>
                      <div className="analytics-product-name">
                        <strong>{product.product}</strong>
                        <span>{product.productId}</span>
                      </div>
                    </td>

                    <td>{number(product.unitsSold)}</td>
                    <td>{money(product.unitPrice)}</td>
                    <td>{money(product.grossRevenue)}</td>
                    <td>{product.costKnown ? money(product.materialCostPerUnit) : "Not set"}</td>
                    <td>{money(product.totalCOGS)}</td>
                    <td className="analytics-positive-value">
                      {money(product.grossProfit)}
                    </td>

                    <td className="analytics-no-export">
                      <button
                        className="analytics-icon-btn"
                        onClick={() =>
                          openCostEditor(
                            products.find(
                              (item) => item.id === product.id
                            )
                          )
                        }
                        title="Edit product costs"
                      >
                        <Edit3 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* EXPENSE MANAGEMENT */}

        <div className="analytics-panel">
          <div className="analytics-panel-heading analytics-expense-heading">
            <div>
              <h2>Store Expense Management</h2>
              <p>Manage operating expenses and inventory purchases</p>
            </div>

            <button
              className="analytics-primary-btn analytics-no-export"
              onClick={openAddExpense}
            >
              <Plus size={15} />
              Add Expense
            </button>
          </div>

          <div className="analytics-expense-summary">
            <div>
              <span>Operating Expenses</span>
              <strong>{money(operatingExpenses)}</strong>
            </div>

            <div>
              <span>Inventory Purchases</span>
              <strong>{money(inventoryPurchases)}</strong>
            </div>

            <div>
              <span>Total Cash Outflow</span>
              <strong>{money(totalExpenseOutflow)}</strong>
            </div>
          </div>

          <div className="analytics-expense-toolbar analytics-no-export">
            <div className="analytics-search">
              <Search size={15} />

              <input
                type="text"
                placeholder="Search expenses..."
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
              />
            </div>

            <select
              aria-label="Filter expenses by category"
              value={expenseFilter}
              onChange={(event) => setExpenseFilter(event.target.value)}
            >
              <option value="All">All Expenses</option>
              <option value="Operating Expense">Operating Expenses</option>
              <option value="Inventory Purchase">Inventory Purchases</option>
            </select>
          </div>

          <div className="analytics-table-wrap" tabIndex={0} role="region" aria-label="Report table">
            <table className="analytics-table">
              <thead>
                <tr>
                  <th>EXPENSE ID</th>
                  <th>DESCRIPTION</th>
                  <th>CATEGORY</th>
                  <th>TYPE</th>
                  <th>DATE</th>
                  <th>VENDOR</th>
                  <th>PAYMENT METHOD</th>
                  <th>AMOUNT</th>
                  <th className="analytics-no-export">ACTIONS</th>
                </tr>
              </thead>

              <tbody>
                {filteredExpenses.map((expense) => (
                  <tr key={expense.id}>
                    <td>{expense.ref}</td>

                    <td>
                      <div className="analytics-product-name">
                        <strong>{expense.title}</strong>
                        <span>{expense.description}</span>
                      </div>
                    </td>

                    <td>
                      <span className="analytics-category-pill">
                        {expense.category}
                      </span>
                    </td>

                    <td>
                      <span
                        className={`analytics-expense-type ${
                          expense.type === "Inventory Purchase"
                            ? "inventory"
                            : "operating"
                        }`}
                      >
                        {expense.type}
                      </span>
                    </td>

                    <td>{expense.date}</td>
                    <td>{expense.vendor}</td>
                    <td>{expense.paymentMethod}</td>

                    <td className="analytics-expense-amount">
                      {money(expense.amount)}
                    </td>

                    <td className="analytics-no-export">
                      <div className="analytics-row-actions">
                        <button
                          onClick={() => openEditExpense(expense)}
                          title="Edit expense"
                        >
                          <Edit3 size={13} />
                        </button>

                        <button
                          onClick={() => deleteExpense(expense.id)}
                          title="Delete expense"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}

                {filteredExpenses.length === 0 && (
                  <tr>
                    <td colSpan="9">
                      <div className="analytics-empty">
                        <Receipt size={25} />
                        <strong>No expenses found</strong>
                        <span>Try changing your search or filter.</span>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* EXPENSE BREAKDOWN */}

        <div className="analytics-panel">
          <div className="analytics-panel-heading">
            <div>
              <h2>Operating Expense Breakdown</h2>
              <p>Distribution of operating expenses by category</p>
            </div>
          </div>

          <div className="analytics-breakdown-content">
            <div className="analytics-breakdown-chart">
              <ResponsiveContainer width="100%" height={240}>
                <PieChart>
                  <Pie
                    data={expenseBreakdown}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius="88%"
                    innerRadius="52%"
                    paddingAngle={3}
                  >
                    {expenseBreakdown.map((item, index) => (
                      <Cell
                        key={item.name}
                        fill={chartPalette[index % chartPalette.length]}
                      />
                    ))}
                  </Pie>

                  <Tooltip formatter={(value) => money(value)} />
                </PieChart>
              </ResponsiveContainer>
              <DonutLegend items={expenseBreakdown} nameKey="name" valueKey="value" />
            </div>

            <div className="analytics-breakdown-note">
              <div className="analytics-breakdown-note-icon">
                <Receipt size={20} />
              </div>

              <h3>Operating Expense Total</h3>

              <p>
                Total business running expenses recorded in this
                report, excluding inventory purchases.
              </p>

              <strong>{money(operatingExpenses)}</strong>

              <span>Inventory purchases are shown separately.</span>
            </div>
          </div>
        </div>

        {/* DETAILED EXPORT TABLES */}

        <section className="analytics-panel">
          <div className="analytics-panel-heading">
            <div>
              <h2>Detailed Financial Records</h2>
              <p>
                Source records included in PDF, image, Excel, CSV
                and TXT exports
              </p>
            </div>
          </div>

          <div className="analytics-detail-section">
            <h3>Gross Revenue Sources</h3>
            <div className="analytics-table-wrap" tabIndex={0} role="region" aria-label="Report table">
              <table className="analytics-table">
                <thead>
                  <tr>
                    <th>ORDER ID</th>
                    <th>DATE</th>
                    <th>CUSTOMER</th>
                    <th>PRODUCT</th>
                    <th>CATEGORY</th>
                    <th>QUANTITY</th>
                    <th>UNIT PRICE</th>
                    <th>GROSS AMOUNT</th>
                  </tr>
                </thead>
                <tbody>
                  {grossRevenueRecords.map((record) => (
                    <tr key={record.orderId}>
                      <td>{record.orderId}</td>
                      <td>{record.orderDate}</td>
                      <td>{record.customer}</td>
                      <td>{record.product}</td>
                      <td>{record.category}</td>
                      <td>{record.quantity}</td>
                      <td>{money(record.unitPrice)}</td>
                      <td>{money(record.grossAmount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="analytics-detail-section">
            <h3>Discount Records</h3>
            <div className="analytics-table-wrap" tabIndex={0} role="region" aria-label="Report table">
              <table className="analytics-table">
                <thead>
                  <tr>
                    <th>DISCOUNT ID</th>
                    <th>ORDER ID</th>
                    <th>COUPON</th>
                    <th>DATE</th>
                    <th>TYPE</th>
                    <th>AMOUNT</th>
                    <th>STATUS</th>
                  </tr>
                </thead>
                <tbody>
                  {discountRecords.map((record) => (
                    <tr key={record.discountId}>
                      <td>{record.discountId}</td>
                      <td>{record.orderId}</td>
                      <td>{record.couponCode}</td>
                      <td>{record.date}</td>
                      <td>{record.discountType}</td>
                      <td>{money(record.amount)}</td>
                      <td>{record.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="analytics-detail-section">
            <h3>Refund & Return Records</h3>
            <div className="analytics-table-wrap" tabIndex={0} role="region" aria-label="Report table">
              <table className="analytics-table">
                <thead>
                  <tr>
                    <th>REFUND ID</th>
                    <th>ORDER ID</th>
                    <th>PRODUCT</th>
                    <th>ORDER DATE</th>
                    <th>RETURN DATE</th>
                    <th>REASON</th>
                    <th>EVIDENCE REFERENCE</th>
                    <th>REFUND AMOUNT</th>
                    <th>STATUS</th>
                  </tr>
                </thead>
                <tbody>
                  {refundRecords.map((record) => (
                    <tr key={record.refundId}>
                      <td>{record.refundId}</td>
                      <td>{record.orderId}</td>
                      <td>{record.product}</td>
                      <td>{record.orderDate}</td>
                      <td>{record.returnDate}</td>
                      <td>{record.reason}</td>
                      <td>{record.evidence}</td>
                      <td>{money(record.refundAmount)}</td>
                      <td>{record.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="analytics-detail-section">
            <h3>Payment Transactions</h3>
            <div className="analytics-table-wrap" tabIndex={0} role="region" aria-label="Report table">
              <table className="analytics-table">
                <thead>
                  <tr>
                    <th>TRANSACTION ID</th>
                    <th>ORDER ID</th>
                    <th>DATE</th>
                    <th>PRODUCT</th>
                    <th>PAYMENT METHOD</th>
                    <th>GROSS AMOUNT</th>
                    <th>DISCOUNT</th>
                    <th>PAID AMOUNT</th>
                    <th>STATUS</th>
                  </tr>
                </thead>
                <tbody>
                  {paymentRecords.map((record) => (
                    <tr key={record.transactionId}>
                      <td>{record.transactionId}</td>
                      <td>{record.orderId}</td>
                      <td>{record.date}</td>
                      <td>{record.product}</td>
                      <td>{record.paymentMethod}</td>
                      <td>{money(record.grossAmount)}</td>
                      <td>{money(record.discount)}</td>
                      <td>{money(record.paidAmount)}</td>
                      <td>{record.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="analytics-detail-section">
            <h3>Cost of Goods Sold Details</h3>
            <div className="analytics-table-wrap" tabIndex={0} role="region" aria-label="Report table">
              <table className="analytics-table">
                <thead>
                  <tr>
                    <th>PRODUCT ID</th>
                    <th>PRODUCT</th>
                    <th>QUANTITY SOLD</th>
                    <th>MATERIAL COST / UNIT</th>
                    <th>PRODUCTION COST / UNIT</th>
                    <th>TOTAL MATERIAL COST</th>
                    <th>TOTAL PRODUCTION COST</th>
                    <th>TOTAL COGS</th>
                  </tr>
                </thead>
                <tbody>
                  {cogsRecords.map((record) => (
                    <tr key={record.productId}>
                      <td>{record.productId}</td>
                      <td>{record.product}</td>
                      <td>{record.quantitySold}</td>
                      <td>{money(record.materialCostPerUnit)}</td>
                      <td>{money(record.productionCostPerUnit)}</td>
                      <td>{money(record.totalMaterialCost)}</td>
                      <td>{money(record.totalProductionCost)}</td>
                      <td>{money(record.totalCOGS)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="analytics-detail-section">
            <h3>Operating Expense Details</h3>
            <div className="analytics-table-wrap" tabIndex={0} role="region" aria-label="Report table">
              <table className="analytics-table">
                <thead>
                  <tr>
                    <th>EXPENSE ID</th>
                    <th>DATE</th>
                    <th>DESCRIPTION</th>
                    <th>CATEGORY</th>
                    <th>VENDOR</th>
                    <th>PAYMENT METHOD</th>
                    <th>AMOUNT</th>
                  </tr>
                </thead>
                <tbody>
                  {operatingExpenseRecords.map((record) => (
                    <tr key={record.id}>
                      <td>{record.id}</td>
                      <td>{record.date}</td>
                      <td>{record.title}</td>
                      <td>{record.category}</td>
                      <td>{record.vendor}</td>
                      <td>{record.paymentMethod}</td>
                      <td>{money(record.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="analytics-detail-section">
            <h3>Inventory Purchase Details</h3>
            <div className="analytics-table-wrap" tabIndex={0} role="region" aria-label="Report table">
              <table className="analytics-table">
                <thead>
                  <tr>
                    <th>PURCHASE ID</th>
                    <th>DATE</th>
                    <th>ITEM</th>
                    <th>CATEGORY</th>
                    <th>SUPPLIER</th>
                    <th>PAYMENT METHOD</th>
                    <th>AMOUNT</th>
                  </tr>
                </thead>
                <tbody>
                  {inventoryPurchaseRecords.map((record) => (
                    <tr key={record.purchaseId}>
                      <td>{record.purchaseId}</td>
                      <td>{record.date}</td>
                      <td>{record.item}</td>
                      <td>{record.category}</td>
                      <td>{record.supplier}</td>
                      <td>{record.paymentMethod}</td>
                      <td>{money(record.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="analytics-detail-section">
            <h3>Net Sales & Profit Details</h3>
            <div className="analytics-table-wrap" tabIndex={0} role="region" aria-label="Report table">
              <table className="analytics-table">
                <thead>
                  <tr>
                    <th>PRODUCT</th>
                    <th>GROSS REVENUE</th>
                    <th>DISCOUNTS</th>
                    <th>REFUNDS</th>
                    <th>NET SALES</th>
                    <th>COGS</th>
                    <th>GROSS PROFIT</th>
                  </tr>
                </thead>
                <tbody>
                  {productReport.map((record) => (
                    <tr key={record.productId}>
                      <td>{record.product}</td>
                      <td>{money(record.grossRevenue)}</td>
                      <td>{money(record.discounts)}</td>
                      <td>{money(record.refunds)}</td>
                      <td>{money(record.netSales)}</td>
                      <td>{money(record.totalCOGS)}</td>
                      <td>{money(record.grossProfit)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="analytics-detail-section">
            <h3>Final Profit Summary</h3>
            <div className="analytics-table-wrap" tabIndex={0} role="region" aria-label="Report table">
              <table className="analytics-table">
                <thead>
                  <tr>
                    <th>DESCRIPTION</th>
                    <th>AMOUNT</th>
                    <th>CALCULATION</th>
                  </tr>
                </thead>
                <tbody>
                  {netProfitRecords.map((record) => (
                    <tr key={record.description}>
                      <td>{record.description}</td>
                      <td>{money(record.amount)}</td>
                      <td>{record.calculation}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <div className="analytics-cost-explanation">
          <AlertCircle size={17} />

          <p>
            <strong>Report data note:</strong> These figures come from your
            order, refund and expense records. Check them against your
            Razorpay settlements and bank statements before using them for
            accounting or tax filing.
          </p>
        </div>
      </div>

      {/* EXPENSE MODAL */}

      {expenseModalOpen && (
        <div
          className="analytics-modal-overlay"
          onClick={() => setExpenseModalOpen(false)}
        >
          <div
            className="analytics-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="analytics-modal-heading">
              <div>
                <span>EXPENSE MANAGEMENT</span>
                <h2>{editingExpense ? "Edit Expense" : "Add Expense"}</h2>
              </div>

              <button onClick={() => setExpenseModalOpen(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={saveExpense}>
              <div className="analytics-form-grid">
                <label className="analytics-form-full">
                  Expense Title
                  <input
                    value={expenseForm.title}
                    onChange={(event) =>
                      setExpenseForm({
                        ...expenseForm,
                        title: event.target.value,
                      })
                    }
                    placeholder="Enter expense title"
                    required
                  />
                </label>

                <label>
                  Category
                  <select
                    value={expenseForm.category}
                    onChange={(event) =>
                      setExpenseForm({
                        ...expenseForm,
                        category: event.target.value,
                      })
                    }
                  >
                    {EXPENSE_CATEGORIES.map((category) => (
                      <option key={category}>{category}</option>
                    ))}
                  </select>
                </label>

                <label>
                  Amount (₹)
                  <input
                    type="number"
                    min="1"
                    value={expenseForm.amount}
                    onChange={(event) =>
                      setExpenseForm({
                        ...expenseForm,
                        amount: event.target.value,
                      })
                    }
                    placeholder="Enter amount"
                    required
                  />
                </label>

                <label>
                  Date
                  <input
                    type="date"
                    value={expenseForm.date}
                    onChange={(event) =>
                      setExpenseForm({
                        ...expenseForm,
                        date: event.target.value,
                      })
                    }
                    required
                  />
                </label>

                <label>
                  Payment Method
                  <select
                    value={expenseForm.paymentMethod}
                    onChange={(event) =>
                      setExpenseForm({
                        ...expenseForm,
                        paymentMethod: event.target.value,
                      })
                    }
                  >
                    <option>UPI</option>
                    <option>Card</option>
                    <option>Cash</option>
                    <option>Bank Transfer</option>
                  </select>
                </label>

                <label className="analytics-form-full">
                  Vendor / Supplier
                  <input
                    value={expenseForm.vendor}
                    onChange={(event) =>
                      setExpenseForm({
                        ...expenseForm,
                        vendor: event.target.value,
                      })
                    }
                    placeholder="Enter vendor name"
                  />
                </label>

                <label className="analytics-form-full">
                  Description
                  <textarea
                    rows="3"
                    value={expenseForm.description}
                    onChange={(event) =>
                      setExpenseForm({
                        ...expenseForm,
                        description: event.target.value,
                      })
                    }
                    placeholder="Add expense details"
                  />
                </label>
              </div>

              <div className="analytics-inventory-warning">
                Raw Materials expenses are classified as Inventory Purchases.
                Other categories are classified as Operating Expenses.
              </div>

              <div className="analytics-modal-actions">
                <button
                  type="button"
                  className="analytics-cancel-btn"
                  onClick={() => setExpenseModalOpen(false)}
                >
                  Cancel
                </button>

                <button type="submit" className="analytics-primary-btn" disabled={saving}>
                  {saving ? "Saving..." : editingExpense ? "Save Changes" : "Add Expense"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PRODUCT COST MODAL */}

      {costModalOpen && editingProduct && (
        <div
          className="analytics-modal-overlay"
          onClick={() => setCostModalOpen(false)}
        >
          <div
            className="analytics-modal analytics-cost-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="analytics-modal-heading">
              <div>
                <span>PRODUCT COST MANAGEMENT</span>
                <h2>Edit Product Cost</h2>
              </div>

              <button onClick={() => setCostModalOpen(false)}>
                <X size={18} />
              </button>
            </div>

            <div className="analytics-cost-product">
              {editingProduct.name}
            </div>

            <form onSubmit={saveProductCost}>
              <label className="analytics-form-label">
                Cost Price Per Unit (₹)
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={costForm.costPrice}
                  onChange={(event) =>
                    setCostForm({ costPrice: event.target.value })
                  }
                  placeholder="Material + production cost"
                />
              </label>

              <div className="analytics-cost-total">
                <span>Selling Price</span>
                <strong>{money(editingProduct.sellingPrice)}</strong>
              </div>

              <div className="analytics-cost-total">
                <span>Margin Per Unit</span>
                <strong>
                  {costForm.costPrice === ""
                    ? "—"
                    : money(editingProduct.sellingPrice - Number(costForm.costPrice || 0))}
                </strong>
              </div>

              <div className="analytics-modal-actions">
                <button
                  type="button"
                  className="analytics-cancel-btn"
                  onClick={() => setCostModalOpen(false)}
                >
                  Cancel
                </button>

                <button type="submit" className="analytics-primary-btn" disabled={saving}>
                  {saving ? "Saving..." : "Save Cost"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* NOTIFICATION */}

      {notice && (
        <div className="analytics-notice analytics-no-export">
          <CheckCircle2 size={16} />
          <span>{notice}</span>
          <button onClick={closeNotice}>
            <X size={15} />
          </button>
        </div>
      )}
    </div>
  );
}

