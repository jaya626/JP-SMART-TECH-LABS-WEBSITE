
import { useMemo, useRef, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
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

import {
  Activity,
  AlertCircle,
  ArrowDownRight,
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

import html2canvas from "html2canvas";
import jsPDF from "jspdf";
import * as XLSX from "xlsx";
import JSZip from "jszip";

import "../../styles/seller/seller-analytics.css";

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
  const text = String(value ?? "");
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

/*
|--------------------------------------------------------------------------
| DEMO PRODUCT SALES
|--------------------------------------------------------------------------
| These sample records reproduce the sample financial totals.
| Replace these with actual order records when the backend is connected.
*/

const initialProducts = [
  {
    id: "PRD-001",
    name: "PLA White Filament",
    category: "PLA",
    unitsSold: 85,
    sellingPrice: 850,
    materialCost: 430,
    productionCost: 45,
  },
  {
    id: "PRD-002",
    name: "PETG Black Filament",
    category: "PETG",
    unitsSold: 62,
    sellingPrice: 1100,
    materialCost: 580,
    productionCost: 55,
  },
  {
    id: "PRD-003",
    name: "TPU Flexible Filament",
    category: "TPU",
    unitsSold: 35,
    sellingPrice: 1450,
    materialCost: 820,
    productionCost: 75,
  },
  {
    id: "PRD-004",
    name: "PVA Support Filament",
    category: "PVA",
    unitsSold: 28,
    sellingPrice: 1250,
    materialCost: 690,
    productionCost: 60,
  },
  {
    id: "PRD-005",
    name: "Custom 3D Printed Model",
    category: "Custom Printing",
    unitsSold: 48,
    sellingPrice: 1800,
    materialCost: 650,
    productionCost: 280,
  },
];

/*
|--------------------------------------------------------------------------
| DEMO EXPENSE RECORDS
|--------------------------------------------------------------------------
*/

const initialExpenses = [
  {
    id: "EXP-001",
    title: "Electricity Bill",
    category: "Utilities",
    amount: 4500,
    date: "2026-11-04",
    paymentMethod: "UPI",
    vendor: "Electricity Board",
    description: "Monthly electricity charges",
    type: "Operating Expense",
  },
  {
    id: "EXP-002",
    title: "Printer Maintenance",
    category: "Maintenance",
    amount: 3500,
    date: "2026-11-08",
    paymentMethod: "Bank Transfer",
    vendor: "Printer Service Centre",
    description: "Routine printer maintenance",
    type: "Operating Expense",
  },
  {
    id: "EXP-003",
    title: "Packaging Materials",
    category: "Packaging",
    amount: 2200,
    date: "2026-11-12",
    paymentMethod: "UPI",
    vendor: "Packaging Supplier",
    description: "Boxes and protective packaging",
    type: "Operating Expense",
  },
  {
    id: "EXP-004",
    title: "Social Media Promotion",
    category: "Marketing",
    amount: 3000,
    date: "2026-11-17",
    paymentMethod: "Card",
    vendor: "Digital Advertising",
    description: "Social media promotion",
    type: "Operating Expense",
  },
  {
    id: "EXP-005",
    title: "PLA Material Purchase",
    category: "Raw Materials",
    amount: 12000,
    date: "2026-11-19",
    paymentMethod: "Bank Transfer",
    vendor: "Filament Supplier",
    description: "PLA filament stock purchase",
    type: "Inventory Purchase",
  },
  {
    id: "EXP-006",
    title: "Shipping Charges",
    category: "Shipping",
    amount: 1800,
    date: "2026-11-23",
    paymentMethod: "UPI",
    vendor: "Courier Partner",
    description: "Order shipping expenses",
    type: "Operating Expense",
  },
];

/*
|--------------------------------------------------------------------------
| DEMO DISCOUNT AND REFUND RECORDS
|--------------------------------------------------------------------------
*/

const discountRecords = [
  {
    discountId: "DEMO-DIS-001",
    orderId: "DEMO-AGG-001",
    couponCode: "WELCOME10",
    date: "2026-11-05",
    discountType: "Promotional Discount",
    amount: 2000,
    status: "Applied",
  },
  {
    discountId: "DEMO-DIS-002",
    orderId: "DEMO-AGG-005",
    couponCode: "PRINT200",
    date: "2026-11-15",
    discountType: "Promotional Discount",
    amount: 3000,
    status: "Applied",
  },
];

const refundRecords = [
  {
    refundId: "DEMO-REF-001",
    orderId: "DEMO-AGG-001",
    product: "PLA White Filament",
    orderDate: "2026-11-05",
    returnDate: "2026-11-10",
    reason: "Product damaged during delivery",
    evidence: "DEMO-EVIDENCE-001.jpg",
    refundAmount: 850,
    paymentMethod: "UPI",
    status: "Refunded",
  },
  {
    refundId: "DEMO-REF-002",
    orderId: "DEMO-AGG-005",
    product: "Custom 3D Printed Model",
    orderDate: "2026-11-15",
    returnDate: "2026-11-21",
    reason: "Product did not match the requested dimensions",
    evidence: "DEMO-EVIDENCE-002.jpg",
    refundAmount: 1650,
    paymentMethod: "Card",
    status: "Refunded",
  },
];

/*
|--------------------------------------------------------------------------
| SAMPLE SALES SOURCE RECORDS
|--------------------------------------------------------------------------
| Each record represents aggregated demo sales for a product.
| It is not an individual customer's actual order.
*/

const makeSalesRecords = (products) =>
  products.map((product, index) => ({
    orderId: `DEMO-AGG-${String(index + 1).padStart(3, "0")}`,
    orderDate: `2026-11-${String(index + 5).padStart(2, "0")}`,
    customer: "Demo aggregate customer",
    product: product.name,
    productId: product.id,
    category: product.category,
    quantity: product.unitsSold,
    unitPrice: product.sellingPrice,
    grossAmount: product.unitsSold * product.sellingPrice,
    recordType: "Demo aggregated sales",
  }));

const chartPalette = [
  "#542177",
  "#8E5CA8",
  "#FFA239",
  "#5377BD",
  "#20965B",
  "#D8894A",
];

const monthlyChartData = [
  { name: "Jan", revenue: 18500, expenses: 9400 },
  { name: "Feb", revenue: 22000, expenses: 11200 },
  { name: "Mar", revenue: 26500, expenses: 13500 },
  { name: "Apr", revenue: 23800, expenses: 12100 },
  { name: "May", revenue: 31000, expenses: 15800 },
  { name: "Jun", revenue: 28500, expenses: 14200 },
  { name: "Jul", revenue: 35500, expenses: 17900 },
  { name: "Aug", revenue: 32800, expenses: 16600 },
  { name: "Sep", revenue: 38600, expenses: 19400 },
  { name: "Oct", revenue: 42500, expenses: 21300 },
  { name: "Nov", revenue: 52600, expenses: 26400 },
  { name: "Dec", revenue: 0, expenses: 0 },
];

const weeklyChartData = [
  { name: "Week 1", revenue: 9500, expenses: 4200 },
  { name: "Week 2", revenue: 12800, expenses: 5600 },
  { name: "Week 3", revenue: 14500, expenses: 6100 },
  { name: "Week 4", revenue: 15800, expenses: 7100 },
];

const yearlyChartData = [
  { name: "2022", revenue: 125000, expenses: 78000 },
  { name: "2023", revenue: 195000, expenses: 112000 },
  { name: "2024", revenue: 245000, expenses: 146000 },
  { name: "2025", revenue: 385000, expenses: 221000 },
  { name: "2026", revenue: 312600, expenses: 15000 },
];

const formatPeriod = (period) => {
  if (period === "Weekly") return "Weekly overview";
  if (period === "Yearly") return "Yearly overview";
  return "Monthly overview";
};

export default function SellerAnalytics() {
  const reportRef = useRef(null);

  const [products, setProducts] = useState(initialProducts);
  const [expenses, setExpenses] = useState(initialExpenses);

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

  const [expenseForm, setExpenseForm] = useState({
    title: "",
    category: "Utilities",
    amount: "",
    date: new Date().toISOString().slice(0, 10),
    paymentMethod: "UPI",
    vendor: "",
    description: "",
  });

  const [costForm, setCostForm] = useState({
    materialCost: "",
    productionCost: "",
  });

  /*
  |--------------------------------------------------------------------------
  | FINANCIAL CALCULATIONS
  |--------------------------------------------------------------------------
  */

  const grossRevenue = useMemo(
    () =>
      products.reduce(
        (total, product) =>
          total + product.unitsSold * product.sellingPrice,
        0
      ),
    [products]
  );

  const totalUnitsSold = useMemo(
    () => products.reduce((total, product) => total + product.unitsSold, 0),
    [products]
  );

  const totalDiscounts = discountRecords.reduce(
    (total, record) => total + record.amount,
    0
  );

  const totalRefunds = refundRecords.reduce(
    (total, record) => total + record.refundAmount,
    0
  );

  const netSales = grossRevenue - totalDiscounts - totalRefunds;

  const costOfGoodsSold = useMemo(
    () =>
      products.reduce(
        (total, product) =>
          total +
          product.unitsSold *
            (Number(product.materialCost) +
              Number(product.productionCost)),
        0
      ),
    [products]
  );

  const operatingExpenses = expenses
    .filter((expense) => expense.type === "Operating Expense")
    .reduce((total, expense) => total + Number(expense.amount), 0);

  const inventoryPurchases = expenses
    .filter((expense) => expense.type === "Inventory Purchase")
    .reduce((total, expense) => total + Number(expense.amount), 0);

  const grossProfit = netSales - costOfGoodsSold;
  const netProfit = grossProfit - operatingExpenses;

  const profitMargin =
    netSales > 0 ? (netProfit / netSales) * 100 : 0;

  const totalExpenseOutflow = operatingExpenses + inventoryPurchases;

  const salesRecords = useMemo(
    () => makeSalesRecords(products),
    [products]
  );

  const paymentRecords = salesRecords.map((record, index) => ({
    transactionId: `DEMO-PAY-${String(index + 1).padStart(3, "0")}`,
    orderId: record.orderId,
    date: record.orderDate,
    product: record.product,
    paymentMethod: ["UPI", "Card", "Bank Transfer", "UPI", "Card"][index],
    grossAmount: record.grossAmount,
    discount: index === 0 || index === 4 ? 2000 : 0,
    paidAmount:
      record.grossAmount - (index === 0 || index === 4 ? 2000 : 0),
    status: "Paid - Demo",
  }));

  const productReport = products.map((product, index) => {
    const gross = product.unitsSold * product.sellingPrice;
    const cogs =
      product.unitsSold *
      (Number(product.materialCost) + Number(product.productionCost));

    const discount = index === 0 || index === 4 ? 2000 : 0;
    const refund = index === 0 ? 850 : index === 4 ? 1650 : 0;

    const productNetSales = gross - discount - refund;

    return {
      productId: product.id,
      product: product.name,
      category: product.category,
      unitsSold: product.unitsSold,
      unitPrice: product.sellingPrice,
      grossRevenue: gross,
      discounts: discount,
      refunds: refund,
      netSales: productNetSales,
      materialCostPerUnit: product.materialCost,
      productionCostPerUnit: product.productionCost,
      totalCOGS: cogs,
      grossProfit: productNetSales - cogs,
    };
  });

  const cogsRecords = products.map((product) => ({
    productId: product.id,
    product: product.name,
    category: product.category,
    quantitySold: product.unitsSold,
    materialCostPerUnit: product.materialCost,
    productionCostPerUnit: product.productionCost,
    totalMaterialCost: product.unitsSold * product.materialCost,
    totalProductionCost: product.unitsSold * product.productionCost,
    totalCOGS:
      product.unitsSold *
      (Number(product.materialCost) + Number(product.productionCost)),
  }));

  const operatingExpenseRecords = expenses.filter(
    (expense) => expense.type === "Operating Expense"
  );

  const inventoryPurchaseRecords = expenses
    .filter((expense) => expense.type === "Inventory Purchase")
    .map((expense) => ({
      purchaseId: `DEMO-${expense.id}`,
      date: expense.date,
      item: expense.title,
      category: expense.category,
      supplier: expense.vendor,
      amount: expense.amount,
      paymentMethod: expense.paymentMethod,
      description: expense.description,
      status: "Demo record",
    }));

  const summaryRecords = [
    { metric: "Gross Revenue", amount: grossRevenue },
    { metric: "Discounts", amount: totalDiscounts },
    { metric: "Refunds", amount: totalRefunds },
    { metric: "Net Sales", amount: netSales },
    { metric: "Cost of Goods Sold", amount: costOfGoodsSold },
    { metric: "Gross Profit", amount: grossProfit },
    { metric: "Operating Expenses", amount: operatingExpenses },
    { metric: "Inventory Purchases", amount: inventoryPurchases },
    { metric: "Net Profit", amount: netProfit },
    { metric: "Profit Margin (%)", amount: Number(profitMargin.toFixed(2)) },
  ];

  const grossRevenueRecords = salesRecords.map((record) => ({
    ...record,
    grossAmount: record.grossAmount,
    note: "Demo aggregated product sales; not an individual customer order",
  }));

  const netSalesRecords = productReport.map((record) => ({
    productId: record.productId,
    product: record.product,
    grossRevenue: record.grossRevenue,
    discount: record.discounts,
    refund: record.refunds,
    netSales: record.netSales,
  }));

  const grossProfitRecords = productReport.map((record) => ({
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
    "Product Performance": productReport,
    "Payment Transactions": paymentRecords,
  };

  /*
  |--------------------------------------------------------------------------
  | CHART DATA
  |--------------------------------------------------------------------------
  */

  const selectedChartData =
    period === "Weekly"
      ? weeklyChartData
      : period === "Yearly"
        ? yearlyChartData
        : monthlyChartData;

  const expenseBreakdown = [
    {
      name: "Utilities",
      value: expenses
        .filter((expense) => expense.category === "Utilities")
        .reduce((sum, expense) => sum + Number(expense.amount), 0),
    },
    {
      name: "Maintenance",
      value: expenses
        .filter((expense) => expense.category === "Maintenance")
        .reduce((sum, expense) => sum + Number(expense.amount), 0),
    },
    {
      name: "Packaging",
      value: expenses
        .filter((expense) => expense.category === "Packaging")
        .reduce((sum, expense) => sum + Number(expense.amount), 0),
    },
    {
      name: "Marketing",
      value: expenses
        .filter((expense) => expense.category === "Marketing")
        .reduce((sum, expense) => sum + Number(expense.amount), 0),
    },
    {
      name: "Shipping",
      value: expenses
        .filter((expense) => expense.category === "Shipping")
        .reduce((sum, expense) => sum + Number(expense.amount), 0),
    },
  ].filter((item) => item.value > 0);

  const filteredExpenses = expenses.filter((expense) => {
    const matchesSearch = [
      expense.title,
      expense.category,
      expense.vendor,
      expense.id,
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

    setExpenseForm({
      title: "",
      category: "Utilities",
      amount: "",
      date: new Date().toISOString().slice(0, 10),
      paymentMethod: "UPI",
      vendor: "",
      description: "",
    });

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

  const saveExpense = (event) => {
    event.preventDefault();

    if (
      !expenseForm.title.trim() ||
      !expenseForm.amount ||
      Number(expenseForm.amount) <= 0
    ) {
      setNotice("Please enter a valid expense title and amount.");
      return;
    }

    const type =
      expenseForm.category === "Raw Materials"
        ? "Inventory Purchase"
        : "Operating Expense";

    if (editingExpense) {
      setExpenses((previous) =>
        previous.map((expense) =>
          expense.id === editingExpense.id
            ? {
                ...expense,
                ...expenseForm,
                amount: Number(expenseForm.amount),
                type,
              }
            : expense
        )
      );

      setNotice("Expense updated successfully.");
    } else {
      const newExpense = {
        id: `EXP-${Date.now()}`,
        ...expenseForm,
        amount: Number(expenseForm.amount),
        type,
      };

      setExpenses((previous) => [newExpense, ...previous]);
      setNotice("Expense added successfully.");
    }

    setExpenseModalOpen(false);
  };

  const deleteExpense = (id) => {
    if (!window.confirm("Are you sure you want to delete this expense?")) {
      return;
    }

    setExpenses((previous) =>
      previous.filter((expense) => expense.id !== id)
    );

    setNotice("Expense deleted.");
  };

  /*
  |--------------------------------------------------------------------------
  | PRODUCT COST MANAGEMENT
  |--------------------------------------------------------------------------
  */

  const openCostEditor = (product) => {
    setEditingProduct(product);

    setCostForm({
      materialCost: product.materialCost,
      productionCost: product.productionCost,
    });

    setCostModalOpen(true);
  };

  const saveProductCost = (event) => {
    event.preventDefault();

    if (
      Number(costForm.materialCost) < 0 ||
      Number(costForm.productionCost) < 0
    ) {
      setNotice("Product costs cannot be negative.");
      return;
    }

    setProducts((previous) =>
      previous.map((product) =>
        product.id === editingProduct.id
          ? {
              ...product,
              materialCost: Number(costForm.materialCost),
              productionCost: Number(costForm.productionCost),
            }
          : product
      )
    );

    setCostModalOpen(false);
    setNotice("Product costs updated. Financial calculations refreshed.");
  };

  /*
  |--------------------------------------------------------------------------
  | EXCEL EXPORT
  |--------------------------------------------------------------------------
  */

  const exportExcel = () => {
    try {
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
      "IMPORTANT:",
      "This report currently uses frontend demo data.",
      "Order, payment, refund and inventory records must be connected to the backend.",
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

    const canvas = await html2canvas(reportRef.current, {
      scale: 1.5,
      useCORS: true,
      backgroundColor: "#fffafc",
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
          report.style.background = "#fffafc";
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
            <strong>Demo report:</strong> Sales, refunds and payments currently
            use sample aggregated records. Actual transaction-level details
            will be available after backend integration.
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

            <span className="analytics-live-label">DEMO DATA</span>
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
                      <stop offset="5%" stopColor="#542177" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#542177" stopOpacity={0} />
                    </linearGradient>

                    <linearGradient id="expenseGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#FFA239" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#FFA239" stopOpacity={0} />
                    </linearGradient>
                  </defs>

                  <CartesianGrid strokeDasharray="3 3" stroke="#eee7f1" />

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
                    stroke="#542177"
                    fill="url(#revenueGradient)"
                    strokeWidth={2.5}
                  />

                  <Area
                    type="monotone"
                    dataKey="expenses"
                    name="Expenses"
                    stroke="#FFA239"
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
                    cy="45%"
                    outerRadius={85}
                    innerRadius={48}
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
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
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

          <div className="analytics-table-wrap">
            <table className="analytics-table">
              <thead>
                <tr>
                  <th>PRODUCT</th>
                  <th>UNITS SOLD</th>
                  <th>UNIT PRICE</th>
                  <th>GROSS REVENUE</th>
                  <th>MATERIAL COST / UNIT</th>
                  <th>PRODUCTION COST / UNIT</th>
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
                    <td>{money(product.materialCostPerUnit)}</td>
                    <td>{money(product.productionCostPerUnit)}</td>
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
                              (item) => item.id === product.productId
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
              value={expenseFilter}
              onChange={(event) => setExpenseFilter(event.target.value)}
            >
              <option value="All">All Expenses</option>
              <option value="Operating Expense">Operating Expenses</option>
              <option value="Inventory Purchase">Inventory Purchases</option>
            </select>
          </div>

          <div className="analytics-table-wrap">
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
                    <td>{expense.id}</td>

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
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={expenseBreakdown}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={100}
                    innerRadius={55}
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
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="analytics-breakdown-note">
              <div className="analytics-breakdown-note-icon">
                <Receipt size={20} />
              </div>

              <h3>Operating Expense Total</h3>

              <p>
                Total business running expenses recorded in this sample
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
                Source-level demo records included in PDF, image, Excel, CSV
                and TXT exports
              </p>
            </div>
          </div>

          <div className="analytics-detail-section">
            <h3>Gross Revenue Sources</h3>
            <div className="analytics-table-wrap">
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
            <div className="analytics-table-wrap">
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
            <div className="analytics-table-wrap">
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
            <div className="analytics-table-wrap">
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
            <div className="analytics-table-wrap">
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
            <div className="analytics-table-wrap">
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
            <div className="analytics-table-wrap">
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
            <div className="analytics-table-wrap">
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
            <div className="analytics-table-wrap">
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
            <strong>Report data note:</strong> Detailed order, payment,
            refund, discount and purchase rows are illustrative demo
            aggregations. They are not verified individual transactions.
            Connect the relevant backend records before using these exports
            for accounting, tax filing or financial decisions.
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
                    <option>Utilities</option>
                    <option>Maintenance</option>
                    <option>Packaging</option>
                    <option>Marketing</option>
                    <option>Shipping</option>
                    <option>Raw Materials</option>
                    <option>Other</option>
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

                <button type="submit" className="analytics-primary-btn">
                  {editingExpense ? "Save Changes" : "Add Expense"}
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
                Material Cost Per Unit (₹)
                <input
                  type="number"
                  min="0"
                  value={costForm.materialCost}
                  onChange={(event) =>
                    setCostForm({
                      ...costForm,
                      materialCost: event.target.value,
                    })
                  }
                  required
                />
              </label>

              <label className="analytics-form-label">
                Production Cost Per Unit (₹)
                <input
                  type="number"
                  min="0"
                  value={costForm.productionCost}
                  onChange={(event) =>
                    setCostForm({
                      ...costForm,
                      productionCost: event.target.value,
                    })
                  }
                  required
                />
              </label>

              <div className="analytics-cost-total">
                <span>Total Cost Per Unit</span>
                <strong>
                  {money(
                    Number(costForm.materialCost || 0) +
                      Number(costForm.productionCost || 0)
                  )}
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

                <button type="submit" className="analytics-primary-btn">
                  Save Cost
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

