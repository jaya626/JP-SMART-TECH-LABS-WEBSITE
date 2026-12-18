// Order invoice (A4) and parcel label (A6) as PDF files, drawn in the
// browser from the data the API returns for an order:
//   GET /account/orders/:id/invoice  (customer)
//   GET /seller/orders/:id/invoice   (seller)
// jsPDF is loaded only when a document is downloaded.
//
// The built-in PDF fonts have no rupee sign, so amounts use "Rs.".

export const rupees = (paise) =>
  `Rs. ${(Number(paise || 0) / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export const formatDate = (value) => {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric" });
};

const PAYMENT_LABELS = {
  cod: "Cash on Delivery",
  online: "Online payment",
  upi: "UPI",
  card: "Card",
  netbanking: "Net banking",
  wallet: "Wallet",
};

export const paymentLabel = (invoice) => {
  const method = PAYMENT_LABELS[invoice.paymentMethod] || "Online payment";
  const paid = invoice.paymentStatus === "paid" ? "Paid" : invoice.paymentStatus === "partially_refunded" ? "Paid (part refunded)" : "Not paid yet";
  return `${method} - ${paid}`;
};

// Amount the courier must collect at the door (0 when already paid).
export const amountToCollect = (invoice) =>
  invoice.paymentMethod === "cod" && invoice.paymentStatus !== "paid" ? Number(invoice.totalPaise) : 0;

export const addressLines = (party) =>
  [
    party.addressLine1 || party.address,
    party.addressLine2,
    [party.city, party.state].filter(Boolean).join(", ") + (party.pincode ? ` - ${party.pincode}` : ""),
    party.country,
  ]
    .map((line) => (line || "").trim())
    .filter((line) => line && line !== "-");

const safeFileName = (text) => String(text || "order").replace(/[^A-Za-z0-9_-]+/g, "-");

// ---------- Code 39 barcode (order number on the label) ----------

const CODE39 = {
  0: "nnnwwnwnn", 1: "wnnwnnnnw", 2: "nnwwnnnnw", 3: "wnwwnnnnn", 4: "nnnwwnnnw",
  5: "wnnwwnnnn", 6: "nnwwwnnnn", 7: "nnnwnnwnw", 8: "wnnwnnwnn", 9: "nnwwnnwnn",
  A: "wnnnnwnnw", B: "nnwnnwnnw", C: "wnwnnwnnn", D: "nnnnwwnnw", E: "wnnnwwnnn",
  F: "nnwnwwnnn", G: "nnnnnwwnw", H: "wnnnnwwnn", I: "nnwnnwwnn", J: "nnnnwwwnn",
  K: "wnnnnnnww", L: "nnwnnnnww", M: "wnwnnnnwn", N: "nnnnwnnww", O: "wnnnwnnwn",
  P: "nnwnwnnwn", Q: "nnnnnnwww", R: "wnnnnnwwn", S: "nnwnnnwwn", T: "nnnnwnwwn",
  U: "wwnnnnnnw", V: "nwwnnnnnw", W: "wwwnnnnnn", X: "nwnnwnnnw", Y: "wwnnwnnnn",
  Z: "nwwnwnnnn", "-": "nwnnnnwnw", ".": "wwnnnnwnn", " ": "nwwnnnwnn", "*": "nwnnwnwnn",
};

export const code39Pattern = (text) => {
  const clean = String(text || "").toUpperCase().replace(/[^0-9A-Z. -]/g, "");
  return `*${clean}*`.split("").map((char) => CODE39[char]);
};

const drawBarcode = (pdf, text, x, y, width, height) => {
  const symbols = code39Pattern(text);
  // each symbol: 9 elements + 1 narrow gap; wide = 2.5 narrow
  const unitsPerSymbol = 6 * 1 + 3 * 2.5 + 1;
  const narrow = width / (symbols.length * unitsPerSymbol);
  let cursor = x;
  pdf.setFillColor(0, 0, 0);
  symbols.forEach((pattern) => {
    pattern.split("").forEach((element, index) => {
      const w = element === "w" ? narrow * 2.5 : narrow;
      if (index % 2 === 0) pdf.rect(cursor, y, w, height, "F");
      cursor += w;
    });
    cursor += narrow;
  });
};

// ---------- shared helpers ----------

const loadImage = async (url) => {
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const blob = await response.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
};

const loadJsPdf = async () => (await import("jspdf")).default;

const INK = [11, 18, 32];
const MUTED = [91, 107, 130];
const LINE = [226, 232, 240];
const BAND = [246, 248, 252];
const GOLD = [255, 176, 0];

// ==========================================
// TAX INVOICE (A4)
// ==========================================

export async function downloadInvoicePdf(invoice) {
  const JsPdf = await loadJsPdf();
  const pdf = new JsPdf({ unit: "mm", format: "a4" });
  const logo = await loadImage("/brand/jp-mark.png");

  const W = 210;
  const M = 14;
  const right = W - M;
  const registered = Boolean(invoice.tax);
  const title = registered ? "TAX INVOICE" : "INVOICE";
  let page = 1;

  const text = (value, x, y, options = {}) => pdf.text(String(value ?? ""), x, y, options);
  const font = (size, style = "normal", color = INK) => {
    pdf.setFont("helvetica", style);
    pdf.setFontSize(size);
    pdf.setTextColor(...color);
  };

  const drawHeader = () => {
    font(8, "normal", MUTED);
    text(`${title} (Original for Recipient)`, W / 2, 9, { align: "center" });

    if (logo) pdf.addImage(logo, "PNG", M, 13, 20, 14.3);
    const sx = logo ? M + 24 : M;
    font(13, "bold");
    text(invoice.seller.name, sx, 18);
    font(8.5, "normal", MUTED);
    let sy = 23;
    addressLines(invoice.seller).forEach((line) => {
      text(line, sx, sy);
      sy += 4;
    });
    const contact = [invoice.seller.phone, invoice.seller.email].filter(Boolean).join("  |  ");
    if (contact) {
      text(contact, sx, sy);
      sy += 4;
    }
    if (invoice.seller.gstin) {
      font(8.5, "bold");
      text(`GSTIN: ${invoice.seller.gstin}`, sx, sy);
      sy += 4;
    }

    font(15, "bold");
    text(`Invoice # ${invoice.invoiceNumber}`, right, 18, { align: "right" });
    font(8.5, "normal", MUTED);
    text(`Invoice date: ${formatDate(invoice.invoiceDate)}`, right, 24, { align: "right" });
    text(`Order: ${invoice.orderNumber}`, right, 28.5, { align: "right" });
    text(`Payment: ${paymentLabel(invoice)}`, right, 33, { align: "right" });

    pdf.setFillColor(...GOLD);
    pdf.rect(M, Math.max(sy, 37) + 1, W - 2 * M, 0.8, "F");
    return Math.max(sy, 37) + 6;
  };

  const drawFooter = () => {
    const parts = [invoice.seller.name, invoice.seller.phone, invoice.seller.email, invoice.seller.gstin && `GSTIN ${invoice.seller.gstin}`].filter(Boolean);
    pdf.setDrawColor(...LINE);
    pdf.line(M, 284, right, 284);
    font(7.5, "normal", MUTED);
    text(parts.join("  •  "), W / 2, 288, { align: "center" });
    text(`${page}`, right, 288, { align: "right" });
  };

  let y = drawHeader();

  // ---- bill to / ship to ----
  pdf.setFillColor(...BAND);
  const buyerLines = addressLines(invoice.buyer);
  const boxH = 12 + buyerLines.length * 4.2 + 8;
  pdf.rect(M, y, W - 2 * M, boxH, "F");
  const colW = (W - 2 * M) / 2;
  [["Bill to", M + 4], ["Ship to", M + colW + 4]].forEach(([label, x]) => {
    font(8, "bold", MUTED);
    text(label.toUpperCase(), x, y + 6);
    font(10, "bold");
    text(invoice.buyer.name, x, y + 11.5);
    font(8.5, "normal", INK);
    let ly = y + 16;
    buyerLines.forEach((line) => {
      text(line, x, ly, { maxWidth: colW - 8 });
      ly += 4.2;
    });
    const contact = [invoice.buyer.phone, invoice.buyer.email].filter(Boolean).join("  |  ");
    if (contact) text(contact, x, ly);
  });
  y += boxH + 4;
  font(8.5, "normal", MUTED);
  text(`Place of supply: ${invoice.placeOfSupply || "-"}`, M, y);
  y += 6;

  // ---- items table ----
  const cols = [
    { key: "#", x: M + 2, w: 8 },
    { key: "Description", x: M + 10, w: 82 },
    { key: "HSN", x: M + 94, w: 18 },
    { key: "Rate", x: M + 128, w: 22, align: "right" },
    { key: "Qty", x: M + 142, w: 12, align: "right" },
    { key: "Amount", x: right - 2, w: 30, align: "right" },
  ];

  const drawTableHead = () => {
    pdf.setFillColor(...INK);
    pdf.rect(M, y, W - 2 * M, 8, "F");
    font(8.5, "bold", [255, 255, 255]);
    cols.forEach((col) => text(col.key, col.x, y + 5.4, col.align ? { align: col.align } : undefined));
    y += 8;
  };
  drawTableHead();

  invoice.items.forEach((item, index) => {
    const detail = [item.material && `Material: ${item.material}`, item.sku && `SKU: ${item.sku}`].filter(Boolean).join("  ·  ");
    font(9, "normal");
    const nameLines = pdf.splitTextToSize(item.name, cols[1].w);
    const rowH = 4.6 * nameLines.length + (detail ? 4 : 0) + 4;

    if (y + rowH > 250) {
      drawFooter();
      pdf.addPage();
      page += 1;
      y = drawHeader();
      drawTableHead();
    }

    font(9, "normal");
    text(index + 1, cols[0].x, y + 5);
    text(nameLines, cols[1].x, y + 5);
    if (detail) {
      font(7.5, "normal", MUTED);
      text(detail, cols[1].x, y + 5 + 4.6 * nameLines.length - 0.6);
    }
    font(9, "normal");
    text(item.hsn || "-", cols[2].x, y + 5);
    text(rupees(item.unitPaise), cols[3].x, y + 5, { align: "right" });
    text(item.quantity, cols[4].x, y + 5, { align: "right" });
    text(rupees(item.amountPaise), cols[5].x, y + 5, { align: "right" });
    y += rowH;
    pdf.setDrawColor(...LINE);
    pdf.line(M, y, right, y);
  });

  // ---- totals ----
  const totals = [
    ["Subtotal", rupees(invoice.subtotalPaise)],
    ["Shipping", invoice.shippingPaise > 0 ? rupees(invoice.shippingPaise) : "Free"],
  ];
  if (invoice.discountPaise > 0) totals.push(["Discount", `- ${rupees(invoice.discountPaise)}`]);

  const taxRows = [];
  if (registered) {
    const t = invoice.tax;
    taxRows.push(["Taxable value", rupees(t.taxablePaise)]);
    if (t.type === "CGST_SGST") {
      taxRows.push([`CGST ${t.ratePercent / 2}%`, rupees(t.cgstPaise)]);
      taxRows.push([`SGST ${t.ratePercent / 2}%`, rupees(t.sgstPaise)]);
    } else {
      taxRows.push([`IGST ${t.ratePercent}%`, rupees(t.igstPaise)]);
    }
  }

  const needed = (totals.length + taxRows.length) * 6 + 40;
  if (y + needed > 278) {
    drawFooter();
    pdf.addPage();
    page += 1;
    y = drawHeader();
  }

  y += 6;
  const labelX = right - 62;
  font(9, "normal");
  totals.forEach(([label, value]) => {
    text(label, labelX, y);
    text(value, right - 2, y, { align: "right" });
    y += 5.8;
  });
  pdf.setFillColor(...BAND);
  pdf.rect(labelX - 3, y - 4.2, right - labelX + 3, 8.5, "F");
  font(11, "bold");
  text("Total", labelX, y + 1.4);
  text(rupees(invoice.totalPaise), right - 2, y + 1.4, { align: "right" });
  y += 9;

  if (taxRows.length) {
    font(8, "bold", MUTED);
    text("GST INCLUDED IN TOTAL", labelX, y + 2);
    y += 6.5;
    font(8.5, "normal", MUTED);
    taxRows.forEach(([label, value]) => {
      text(label, labelX, y);
      text(value, right - 2, y, { align: "right" });
      y += 5;
    });
  }

  // ---- words and notes (left column) ----
  let ny = y + 6;
  font(8.5, "bold");
  text("Amount in words:", M, ny);
  font(8.5, "normal");
  const words = pdf.splitTextToSize(invoice.amountInWords, W - 2 * M - 30);
  text(words, M + 28, ny);
  ny += 4.4 * words.length + 4;

  font(8, "bold", MUTED);
  text("NOTES", M, ny);
  ny += 4.5;
  font(8, "normal", MUTED);
  const notes = [
    registered ? "Prices include GST. Tax is shown for your records." : "Prices are inclusive of all applicable taxes.",
    "Report a damaged, wrong or faulty item within 2 days of delivery.",
    "Whether tax is payable under reverse charge: No",
    "This is a computer generated invoice and needs no signature.",
  ];
  notes.forEach((note) => {
    text(`• ${note}`, M, ny);
    ny += 4.2;
  });

  drawFooter();
  pdf.save(`${safeFileName(invoice.invoiceNumber)}.pdf`);
}

// ==========================================
// PARCEL LABEL (A6, 105 x 148 mm)
// Sender and receiver details for the delivery package.
// ==========================================

export async function downloadShippingLabelPdf(invoice) {
  const JsPdf = await loadJsPdf();
  const pdf = new JsPdf({ unit: "mm", format: "a6" });
  const logo = await loadImage("/brand/jp-mark.png");

  const W = 105;
  const M = 6;
  const right = W - M;
  const text = (value, x, y, options = {}) => pdf.text(String(value ?? ""), x, y, options);
  const font = (size, style = "normal", color = [0, 0, 0]) => {
    pdf.setFont("helvetica", style);
    pdf.setFontSize(size);
    pdf.setTextColor(...color);
  };

  pdf.setDrawColor(0, 0, 0);
  pdf.setLineWidth(0.4);
  pdf.rect(3, 3, W - 6, 142);

  // header
  if (logo) pdf.addImage(logo, "PNG", M, 6, 11, 7.9);
  font(10, "bold");
  text(invoice.seller.name, logo ? M + 13 : M, 10.5);
  font(7, "normal", [60, 60, 60]);
  text(invoice.shipment?.courier ? `Courier: ${invoice.shipment.courier}` : "Delivery", logo ? M + 13 : M, 14);
  const collect = amountToCollect(invoice);
  pdf.setFillColor(0, 0, 0);
  pdf.rect(right - 30, 6, 30, 9, "F");
  font(9, "bold", [255, 255, 255]);
  text(collect > 0 ? "COD" : "PREPAID", right - 15, 11.8, { align: "center" });
  pdf.line(3, 18, W - 3, 18);

  // ship to
  let y = 23;
  font(7.5, "bold", [80, 80, 80]);
  text("SHIP TO", M, y);
  y += 5.5;
  font(13, "bold");
  text(invoice.buyer.name, M, y, { maxWidth: W - 2 * M });
  y += 6;
  font(10, "normal");
  addressLines(invoice.buyer).forEach((line) => {
    const lines = pdf.splitTextToSize(line, W - 2 * M);
    text(lines, M, y);
    y += 4.8 * lines.length;
  });
  if (invoice.buyer.pincode) {
    font(16, "bold");
    text(`PIN ${invoice.buyer.pincode}`, M, y + 3);
    y += 8;
  }
  if (invoice.buyer.phone) {
    font(10, "bold");
    text(`Phone: ${invoice.buyer.phone}`, M, y + 1);
    y += 6;
  }

  pdf.line(3, y, W - 3, y);
  y += 5;

  // order details
  font(8, "normal");
  const rows = [
    ["Order", invoice.orderNumber],
    ["Date", formatDate(invoice.invoiceDate)],
    ["Items", `${invoice.items.reduce((sum, item) => sum + Number(item.quantity || 0), 0)} pcs`],
    ["Weight", invoice.totalWeightGrams > 0 ? `${(invoice.totalWeightGrams / 1000).toFixed(2)} kg` : "-"],
  ];
  if (invoice.shipment?.trackingNumber) rows.push(["Tracking", invoice.shipment.trackingNumber]);
  rows.forEach(([label, value], index) => {
    const x = index % 2 === 0 ? M : W / 2 + 1;
    if (index % 2 === 0 && index > 0) y += 5;
    font(7, "bold", [90, 90, 90]);
    text(label.toUpperCase(), x, y);
    font(8.5, "bold");
    text(value, x + 15, y);
  });
  y += 7;

  if (collect > 0) {
    pdf.setFillColor(0, 0, 0);
    pdf.rect(M, y - 4, W - 2 * M, 9, "F");
    font(11, "bold", [255, 255, 255]);
    text(`COLLECT ${rupees(collect)} IN CASH`, W / 2, y + 2, { align: "center" });
    y += 9;
  }

  // barcode
  drawBarcode(pdf, invoice.orderNumber, M + 4, y, W - 2 * M - 8, 13);
  font(8, "normal");
  text(invoice.orderNumber, W / 2, y + 17, { align: "center" });
  y += 21;

  // from
  pdf.line(3, y - 1, W - 3, y - 1);
  font(7, "bold", [80, 80, 80]);
  text("FROM (RETURN ADDRESS)", M, y + 3);
  font(8, "bold");
  text(invoice.seller.name, M, y + 7.5);
  font(7.5, "normal");
  let fy = y + 11.5;
  addressLines(invoice.seller).forEach((line) => {
    if (fy > 142) return;
    text(line, M, fy, { maxWidth: W - 2 * M });
    fy += 3.6;
  });
  if (invoice.seller.phone && fy <= 142) text(`Phone: ${invoice.seller.phone}`, M, fy);

  pdf.save(`Label-${safeFileName(invoice.orderNumber)}.pdf`);
}
