// Shipping label (A4) as a PDF file, drawn in the browser from the data the
// API returns for an order (GET /seller/orders/:id/invoice), and helpers it
// shares with the bill (billPdf.js). jsPDF is loaded only when needed.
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

export const safeFileName = (text) => String(text || "order").replace(/[^A-Za-z0-9_-]+/g, "-");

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

// ==========================================
// SHIPPING LABEL (A4 sheet)
// Top row: FROM (with the JP mark) beside TO, each with name, address and
// mobile number. Below: payment, order details, a scannable barcode and the
// package contents.
// ==========================================

export async function downloadShippingLabelPdf(invoice) {
  const JsPdf = await loadJsPdf();
  const pdf = new JsPdf({ unit: "mm", format: "a4" });
  const logo = await loadImage("/brand/jp-mark-v3-512.png");

  const W = 210;
  const H = 297;
  const FRAME = 8;
  const M = 14;
  const GAP = 6;
  const BOX_W = (W - 2 * M - GAP) / 2;
  const PAD = 5;
  const INNER = BOX_W - 2 * PAD;
  const BOTTOM = H - FRAME - 16;

  const text = (value, x, y, options = {}) => pdf.text(String(value ?? ""), x, y, options);
  const font = (size, style = "normal", color = INK) => {
    pdf.setFont("helvetica", style);
    pdf.setFontSize(size);
    pdf.setTextColor(...color);
  };
  // Wraps text at the given width in the font it will be drawn in.
  const wrap = (value, width, size, style) => {
    font(size, style);
    return pdf.splitTextToSize(String(value ?? ""), width);
  };

  // ---------- FROM / TO boxes ----------

  const HEADER_H = 15;

  // Lines for one address box: [text lines, size, style, line height, gap after].
  const partyRows = (party, receiver) => {
    const rows = [[wrap(party.name || "-", INNER, receiver ? 15 : 12.5, "bold"), receiver ? 15 : 12.5, "bold", receiver ? 6.4 : 5.4, 1.5]];
    const address = addressLines(party).filter((line) => !(receiver && party.pincode && line === party.country));
    address.forEach((line) => {
      rows.push([wrap(line, INNER, receiver ? 11 : 10, "normal"), receiver ? 11 : 10, "normal", receiver ? 5.2 : 4.7, 0]);
    });
    if (receiver && party.pincode) {
      // Room above the large PIN so it never touches the address.
      rows[rows.length - 1][4] += 3.5;
      rows.push([[`PIN ${party.pincode}`], 17, "bold", 7.5, 0]);
    }
    if (party.phone) rows.push([[`Mobile: ${party.phone}`], receiver ? 12.5 : 11, "bold", 6, 0]);
    return rows;
  };

  const rowsHeight = (rows) => rows.reduce((sum, [lines, , , lh, gap]) => sum + lines.length * lh + gap, 0);

  const sender = partyRows(invoice.seller, false);
  const receiver = partyRows(invoice.buyer, true);
  const top = FRAME + 8;
  const boxH = Math.max(72, HEADER_H + 6 + Math.max(rowsHeight(sender), rowsHeight(receiver)) + PAD);

  const drawBox = (x, label, note, rows, withLogo) => {
    pdf.setDrawColor(...INK);
    pdf.setLineWidth(0.6);
    pdf.roundedRect(x, top, BOX_W, boxH, 2.5, 2.5);

    let lx = x + PAD;
    if (withLogo && logo) {
      pdf.addImage(logo, "PNG", x + PAD, top + PAD, 13, 13, "jp-logo", "FAST");
      lx += 16;
    }
    font(11, "bold", INK);
    text(label, lx, top + PAD + 5.5);
    font(8.5, "normal", MUTED);
    text(note, lx, top + PAD + 10.5);

    pdf.setDrawColor(...LINE);
    pdf.setLineWidth(0.3);
    pdf.line(x + PAD, top + PAD + HEADER_H, x + BOX_W - PAD, top + PAD + HEADER_H);

    let y = top + PAD + HEADER_H + 7;
    rows.forEach(([lines, size, style, lh, gap]) => {
      font(size, style, INK);
      lines.forEach((line) => {
        text(line, x + PAD, y);
        y += lh;
      });
      y += gap;
    });
  };

  drawBox(M, "FROM", "Sender / return address", sender, true);
  drawBox(M + BOX_W + GAP, "TO", "Deliver to", receiver, false);

  let y = top + boxH + 8;

  // ---------- payment ----------

  const collect = amountToCollect(invoice);
  if (collect > 0) {
    pdf.setFillColor(...INK);
    pdf.rect(M, y, W - 2 * M, 13, "F");
    font(14, "bold", [255, 255, 255]);
    text(`CASH ON DELIVERY - COLLECT ${rupees(collect)}`, W / 2, y + 8.6, { align: "center" });
  } else {
    pdf.setDrawColor(...INK);
    pdf.setLineWidth(0.6);
    pdf.rect(M, y, W - 2 * M, 13);
    font(13, "bold", INK);
    text("PREPAID - DO NOT COLLECT CASH", W / 2, y + 8.4, { align: "center" });
  }
  y += 21;

  // ---------- order details ----------

  const itemCount = invoice.items.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
  const details = [
    ["Order number", invoice.orderNumber],
    ["Order date", formatDate(invoice.invoiceDate)],
    ["Courier", invoice.shipment?.courier || "-"],
    ["Items", `${itemCount} ${itemCount === 1 ? "piece" : "pieces"}`],
    ["Weight", invoice.totalWeightGrams > 0 ? `${(invoice.totalWeightGrams / 1000).toFixed(2)} kg` : "-"],
    ["Tracking number", invoice.shipment?.trackingNumber || "-"],
  ];
  const colW = (W - 2 * M) / 3;
  details.forEach(([label, value], index) => {
    const x = M + (index % 3) * colW;
    const rowY = y + Math.floor(index / 3) * 13;
    font(8, "bold", MUTED);
    text(label.toUpperCase(), x, rowY);
    font(11.5, "bold", INK);
    text(pdf.splitTextToSize(String(value), colW - 4)[0], x, rowY + 5.5);
  });
  y += 26;

  // ---------- barcode ----------

  const barW = 120;
  drawBarcode(pdf, invoice.orderNumber, (W - barW) / 2, y, barW, 22);
  font(10, "bold", INK);
  text(invoice.orderNumber, W / 2, y + 27.5, { align: "center" });
  y += 37;

  // ---------- package contents ----------

  pdf.setDrawColor(...LINE);
  pdf.setLineWidth(0.3);
  pdf.line(M, y - 5, W - M, y - 5);
  font(11, "bold", INK);
  text("Package contents", M, y + 1);
  y += 7;

  pdf.setFillColor(...BAND);
  pdf.rect(M, y, W - 2 * M, 8, "F");
  font(8, "bold", MUTED);
  text("#", M + 3, y + 5.3);
  text("ITEM", M + 12, y + 5.3);
  text("QTY", W - M - 3, y + 5.3, { align: "right" });
  y += 8;

  const itemWidth = W - 2 * M - 12 - 22;
  let stopped = false;
  invoice.items.forEach((item, index) => {
    if (stopped) return;
    const name = wrap(item.name, itemWidth, 10, "bold");
    const detail = [item.material && `Material: ${item.material}`, item.sku && `Product ID: ${item.sku}`].filter(Boolean).join("   ");
    const rowH = 4 + name.length * 4.6 + (detail ? 4.4 : 0) + 2;

    if (y + rowH > BOTTOM - 6) {
      font(9, "normal", MUTED);
      text(`+ ${invoice.items.length - index} more item(s) - see the bill`, M + 3, y + 5);
      stopped = true;
      return;
    }

    font(10, "normal", INK);
    text(index + 1, M + 3, y + 6);
    font(10, "bold", INK);
    text(name, M + 12, y + 6);
    if (detail) {
      font(8.5, "normal", MUTED);
      text(detail, M + 12, y + 6 + name.length * 4.6);
    }
    font(11, "bold", INK);
    text(item.quantity, W - M - 3, y + 6, { align: "right" });

    y += rowH;
    pdf.setDrawColor(...LINE);
    pdf.line(M, y, W - M, y);
  });

  // ---------- footer ----------

  pdf.setDrawColor(...LINE);
  pdf.line(M, BOTTOM, W - M, BOTTOM);
  font(8.5, "normal", MUTED);
  text("If this parcel can't be delivered, please return it to the FROM address above.", M, BOTTOM + 5.5);
  if (invoice.seller.email) text(invoice.seller.email, W - M, BOTTOM + 5.5, { align: "right" });

  // Outer frame last, so it sits on top of everything.
  pdf.setDrawColor(...INK);
  pdf.setLineWidth(0.5);
  pdf.rect(FRAME, FRAME, W - 2 * FRAME, H - 2 * FRAME);

  pdf.save(`Label-${safeFileName(invoice.orderNumber)}.pdf`);
}
