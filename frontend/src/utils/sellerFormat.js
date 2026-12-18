// Money and date helpers for the seller panel. Amounts are stored in paise.

export const toPaise = (rupees) => {
  if (rupees === "" || rupees === null || rupees === undefined) return null;
  const value = Number(rupees);
  return Number.isFinite(value) ? Math.round(value * 100) : null;
};

export const fromPaise = (paise) =>
  paise === null || paise === undefined || paise === "" ? "" : Number(paise) / 100;

export const formatRupees = (paise, { decimals = false } = {}) =>
  "₹" +
  (Number(paise || 0) / 100).toLocaleString("en-IN", {
    minimumFractionDigits: decimals ? 2 : 0,
    maximumFractionDigits: 2,
  });

export const formatDate = (value, withTime = false) =>
  value
    ? new Date(value).toLocaleString("en-IN", { timeZone: "Asia/Kolkata",
        day: "numeric",
        month: "short",
        year: "numeric",
        ...(withTime ? { hour: "numeric", minute: "2-digit" } : {}),
      })
    : "—";

// yyyy-mm-dd for <input type="date">
export const toDateInput = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

export const titleCase = (value) =>
  String(value || "")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());

// Turns rows into a CSV file download.
export const downloadCsv = (filename, rows) => {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const escape = (value) => {
    const text = value === null || value === undefined ? "" : String(value);
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const csv = [headers.join(","), ...rows.map((row) => headers.map((h) => escape(row[h])).join(","))].join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
};
