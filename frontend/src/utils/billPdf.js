// The bill (A4 PDF) for shop orders and custom prints, and the quotation for
// custom prints in the same design, drawn in the browser
// from the data the API returns:
//   GET /account/orders/:id/invoice           GET /seller/orders/:id/invoice
//   GET /service-requests/:id/invoice         GET /seller/custom-requests/:id/invoice
//   GET /service-requests/:id/quotation       GET /seller/custom-requests/:id/quotation
// A quotation has a quotationNumber in place of the invoiceNumber.
// jsPDF and the fonts are loaded only when a bill is downloaded.
//
// The layout is measured in "px" of the design: 1131 wide, 1600 high.

import anek500 from "../fonts/bill/anek-500.ttf?url";
import anek700 from "../fonts/bill/anek-700.ttf?url";
import montserrat700 from "../fonts/bill/montserrat-700.ttf?url";
import montserrat600Italic from "../fonts/bill/montserrat-600-italic.ttf?url";
import montserrat800Italic from "../fonts/bill/montserrat-800-italic.ttf?url";
import exo800Italic from "../fonts/bill/exo2-800-italic.ttf?url";
import signatureUrl from "../assets/bill/signature.png";

import { CONTACT_EMAIL, CONTACT_PHONE } from "../data/contact";
import { addressLines, formatDate, safeFileName } from "./orderDocuments";
import { loadPdfImage } from "./pdfImage";

const FONTS = { body: anek500, bold: anek700, tab: montserrat700, tagline: montserrat600Italic, title: montserrat800Italic, brand: exo800Italic };

const W = 1131;
const H = 1600;
const MM = 210 / W;
const PT = MM / 0.352778;
const LEFT = 62;
const RIGHT = 1068;
const CONTENT_END = 1480; // above the footer
const SIGN_OFF = 1345; // above "Thank you" and "Authorised by"

const INK = [11, 27, 46];
const MUTED = [84, 96, 110];
const LINE = [170, 178, 188];
const ORANGE = [240, 106, 10];
const PEACH = [255, 210, 163];
const WHITE = [255, 255, 255];
const ORANGE_FADE = [[252, 142, 16], [232, 84, 0]];
const NAVY_FADE = [[8, 22, 39], [22, 48, 80]];

// ---------- wording ----------

// "₹ 470", or "₹ 470.50" when there are paise.
export const billAmount = (paise, symbol = true) => {
  const value = Number(paise || 0);
  const digits = value % 100 ? 2 : 0;
  const text = (value / 100).toLocaleString("en-IN", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return symbol ? `₹ ${text}` : text;
};

const grams = (value) => (value > 0 ? String(Math.round(value * 100) / 100) : "-");

// Custom prints are priced per gram, everything else per piece.
export const billRate = (item, perGram) => {
  if (!perGram) return billAmount(item.unitPaise, false);
  const billed = item.weightGrams + (item.wastageGrams || 0);
  return item.weightGrams > 0 ? billAmount(Math.round(item.amountPaise / billed), false) : "-";
};

// A quotation says what weight its price is for: print + wastage.
export const weightRows = (items) => {
  const weighed = items.filter((item) => item.wastageGrams > 0);
  const total = (key) => grams(weighed.reduce((sum, item) => sum + item[key], 0));
  return weighed.length
    ? [["Weight", `${total("weightGrams")} g`], [`Wastage (${weighed[0].wastagePercent}%)`, `${total("wastageGrams")} g`]]
    : [];
};

const METHODS = { cod: "Cash on Delivery", online: "Online", upi: "UPI", card: "Card", netbanking: "Net banking", wallet: "Wallet", emi: "EMI", paylater: "Pay later" };
const PAID = { paid: "Paid", partially_refunded: "Paid, part refunded", refunded: "Refunded" };

// [label, value] rows of the "Bill Details" (or "Quotation Details") box; rows without a value are left out.
export const billDetails = (bill) => {
  if (bill.quotationNumber) {
    return [
      ["Quotation No.", bill.quotationNumber],
      ["Date", formatDate(bill.invoiceDate)],
      ["Valid Until", bill.validUntil && formatDate(bill.validUntil)],
    ].filter(([, value]) => value);
  }
  const { shipment } = bill;
  const delivery = shipment?.deliveredAt
    ? `Delivered ${formatDate(shipment.deliveredAt)}`
    : shipment?.estimatedDeliveryAt ? `By ${formatDate(shipment.estimatedDeliveryAt)}` : "";
  return [
    ["Bill No.", bill.invoiceNumber],
    ["Date", formatDate(bill.invoiceDate)],
    [bill.kind === "custom" ? "Request No." : "Order No.", bill.orderNumber],
    ["Payment", bill.paymentStatus && `${PAID[bill.paymentStatus] || "Unpaid"} (${METHODS[bill.paymentMethod] || "Online"})`],
    ["Payment ID", bill.paymentId],
    ["Delivery", delivery],
    // A tax invoice must show the seller's GSTIN.
    ["Our GSTIN", bill.tax && bill.seller?.gstin],
    ["Needed by", bill.requiredDate && formatDate(bill.requiredDate)],
  ].filter(([, value]) => value);
};

// The seller's own, or these.
export const quotationTerms = (bill) => bill.terms?.length ? bill.terms : [
  "Prices are based on the provided model and specifications.",
  "Final price may vary based on material and print time.",
  "Design modifications may incur additional cost.",
  ...(bill.validUntil ? ["This quotation is valid until the mentioned date."] : []),
];

// [label, value] rows beside an item's picture.
export const pictureDetails = (item, custom) => {
  const parts = item.parts || [];
  const supports = item.supportGrams;
  return [
    ["Part", parts.length > 1 ? `${parts.length} different parts` : ""],
    ["Material", item.material],
    ["Quantity", custom && parts.length > 1 ? `${item.quantity} pieces` : String(item.quantity)],
    ["Weight", item.weightGrams > 0 ? `${grams(item.weightGrams)} g` : ""],
    ["Supports", supports >= 0.05 ? `${supports.toFixed(1)} g of this weight, removed after printing` : ""],
    ["Product ID", item.sku],
  ].filter(([, value]) => value);
};

// "Bill_BILL-JP-26-27-270101-48213.pdf" or "Quotation_QUO-JP-26-27-….pdf":
// file names can't contain "/".
export const billFileName = ({ invoiceNumber, quotationNumber }) =>
  quotationNumber ? `Quotation_${safeFileName(quotationNumber)}.pdf` : `Bill_${safeFileName(invoiceNumber)}.pdf`;

// ---------- small pictures ----------

// Lucide icons (ISC licence)
const ICONS = {
  person: '<path fill="C" d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2z"/><circle fill="C" cx="12" cy="7" r="4"/>',
  building: '<path d="M6 22V4a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v18zM16 10h4a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h2M10 7h2M10 12h2M10 17h2"/>',
  phone: '<path d="M13.832 16.568a1 1 0 0 0 1.213-.303l.355-.465A2 2 0 0 1 17 15h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.468.351a1 1 0 0 0-.292 1.233 14 14 0 0 0 6.392 6.384"/>',
  mail: '<path d="m22 7-8.991 5.727a2 2 0 0 1-2.009 0L2 7"/><rect x="2" y="4" width="20" height="16" rx="2"/>',
  pin: '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20M2 12h20"/>',
  paper: '<path d="M5 2h14v20H5zM9 7h6M9 12h6M9 17h6"/>',
};

const loadIcon = (name, color) => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[name].replaceAll('"C"', `"${color}"`)}</svg>`;
  return loadPdfImage(`data:image/svg+xml,${encodeURIComponent(svg)}`, { max: 96, background: null });
};

// The round company stamp, in one blue ink.
const drawStamp = async (markUrl) => {
  const mark = await loadPdfImage(markUrl, { max: 400, background: null });
  if (!mark) return null;
  const image = new Image();
  image.src = mark.data;
  await image.decode();

  const size = 480;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const middle = size / 2;
  const w = 270;
  const h = (w * mark.height) / mark.width;
  ctx.drawImage(image, middle - w / 2, middle - h / 2, w, h);
  ctx.globalCompositeOperation = "source-in";
  ctx.fillStyle = "#2f449c";
  ctx.fillRect(0, 0, size, size);
  ctx.globalCompositeOperation = "source-over";

  ctx.strokeStyle = "#2f449c";
  [[232, 8], [152, 4]].forEach(([radius, width]) => {
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(middle, middle, radius, 0, Math.PI * 2);
    ctx.stroke();
  });

  ctx.font = "700 52px Arial, Helvetica, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  // Letters spread evenly over an arc; `flip` keeps the lower word upright.
  const around = (text, centre, spread, flip) => {
    [...text].forEach((letter, index) => {
      const offset = (index / (text.length - 1) - 0.5) * spread;
      const angle = centre + (flip ? -offset : offset);
      ctx.save();
      ctx.translate(middle + Math.cos(angle) * 192, middle + Math.sin(angle) * 192);
      ctx.rotate(angle + (flip ? -Math.PI / 2 : Math.PI / 2));
      ctx.fillText(letter, 0, 0);
      ctx.restore();
    });
  };
  around("JP SMART TECH LABS", -Math.PI / 2, 3.7, false);
  around("COIMBATORE", Math.PI / 2, 1.75, true);
  return { data: canvas.toDataURL("image/png"), type: "PNG", width: size, height: size };
};

const loadFont = async (url) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error("The bill's fonts could not be loaded.");
  const bytes = new Uint8Array(await response.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(binary);
};

// What every document needs: the fonts, the logo and the icons.
const loadLetterhead = async () => {
  const names = Object.keys(FONTS);
  const [fonts, mark, ...icons] = await Promise.all([
    Promise.all(names.map((name) => loadFont(FONTS[name]))),
    loadPdfImage("/brand/jp-logo-v3-mark.png", { max: 500, background: null }),
    ...Object.keys(ICONS).flatMap((name) => [loadIcon(name, "#0b1b2e"), loadIcon(name, "#ffffff")]),
  ]);
  return {
    fonts: names.map((name, index) => [name, fonts[index]]),
    mark,
    icon: (name, white) => icons[Object.keys(ICONS).indexOf(name) * 2 + (white ? 1 : 0)],
  };
};

const loadAssets = async (bill) => {
  const [letterhead, stamp, signature, pictures] = await Promise.all([
    loadLetterhead(),
    drawStamp("/brand/jp-logo-v3-mark.png").catch(() => null),
    loadPdfImage(signatureUrl, { max: 500, background: null }),
    Promise.all(bill.items.map((item) => loadPdfImage(item.imageUrl, { max: 1200 }))),
  ]);
  return { ...letterhead, stamp, signature, pictures };
};

// ---------- drawing ----------

const pen = (pdf) => {
  const style = (font, size, color = INK) => {
    pdf.setFont(font, "normal");
    pdf.setFontSize(size * PT);
    pdf.setTextColor(...color);
  };
  const width = (value) => pdf.getTextWidth(String(value)) / MM;
  const text = (value, x, y, align = "left") => pdf.text(String(value ?? ""), x * MM, y * MM, { align });
  const wrap = (value, max) => pdf.splitTextToSize(String(value ?? ""), max * MM);
  // One line, made smaller when it is too long for the space.
  const fit = (value, x, y, max, [font, size, color], align) => {
    style(font, size, color);
    const actual = width(value);
    if (actual > max) style(font, (size * max) / actual, color);
    text(value, x, y, align);
  };
  const line = (x1, y1, x2, y2, color = LINE, thickness = 1.2) => {
    pdf.setDrawColor(...color);
    pdf.setLineWidth(thickness * MM);
    pdf.line(x1 * MM, y1 * MM, x2 * MM, y2 * MM);
  };
  const frame = (x, y, w, h) => {
    pdf.setDrawColor(...LINE);
    pdf.setLineWidth(1.8 * MM);
    pdf.roundedRect(x * MM, y * MM, w * MM, h * MM, 12 * MM, 12 * MM, "S");
  };
  const path = (points, mode) =>
    pdf.lines(
      points.slice(1).map(([x, y], i) => [(x - points[i][0]) * MM, (y - points[i][1]) * MM]),
      points[0][0] * MM, points[0][1] * MM, [1, 1], mode, true,
    );
  const fill = (points, color) => {
    pdf.setFillColor(...color);
    path(points, "F");
  };
  // Left-to-right fade inside a shape.
  const fade = (points, [from, to]) => {
    const xs = points.map(([x]) => x);
    const ys = points.map(([, y]) => y);
    const x0 = Math.min(...xs);
    const x1 = Math.max(...xs);
    const y0 = Math.min(...ys);
    const steps = 48;
    pdf.saveGraphicsState();
    path(points, null);
    pdf.clip();
    pdf.discardPath();
    for (let i = 0; i < steps; i += 1) {
      const t = i / (steps - 1);
      const x = x0 + ((x1 - x0) * i) / steps;
      pdf.setFillColor(...from.map((value, k) => Math.round(value + (to[k] - value) * t)));
      pdf.rect(x * MM, y0 * MM, (x1 - x) * MM, (Math.max(...ys) - y0) * MM, "F");
    }
    pdf.restoreGraphicsState();
  };
  const image = (picture, x, y, w, h) => {
    if (picture) pdf.addImage(picture.data, picture.type, x * MM, y * MM, w * MM, h * MM, undefined, "FAST");
  };
  // A picture as large as fits in the box, in its middle.
  const contain = (picture, x, y, w, h) => {
    const scale = Math.min(w / picture.width, h / picture.height);
    const pw = picture.width * scale;
    const ph = picture.height * scale;
    image(picture, x + (w - pw) / 2, y + (h - ph) / 2, pw, ph);
  };
  return { style, width, text, wrap, fit, line, frame, fill, fade, image, contain };
};

// The corners (by number, clockwise from top left) of a box, rounded.
const roundBox = (x, y, w, h, r, rounded = [0, 1, 2, 3]) => {
  const centres = [[x + r, y + r], [x + w - r, y + r], [x + w - r, y + h - r], [x + r, y + h - r]];
  const sharp = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  return centres.flatMap(([cx, cy], corner) =>
    rounded.includes(corner)
      ? Array.from({ length: 7 }, (_, i) => {
          const angle = Math.PI + (corner * Math.PI) / 2 + (i * Math.PI) / 12;
          return [cx + Math.cos(angle) * r, cy + Math.sin(angle) * r];
        })
      : [sharp[corner]]);
};

// Every page: logo, corners, footer.
const drawLetterhead = (pdf, p, assets, seller) => {
  p.fade([[948, 0], [1058, 0], [983, 108], [875, 108]], ORANGE_FADE);
  p.fill([[1071, 0], [W, 0], [W, 82], [1014, 82]], INK);

  p.image(assets.mark, 66, 34, 184, 93);
  p.line(270, 43, 270, 122, LINE, 2);
  // The mark already says JP.
  p.style("brand", 42, INK);
  p.text("SMART TECH LABS", 294, 82);
  const brandEnd = 294 + p.width("SMART TECH LABS");
  const centre = (294 + brandEnd) / 2;
  p.style("tab", 12.5, INK);
  ["INNOVATE", "BUILD", "AUTOMATE"].forEach((word, index) => {
    pdf.text(word, (centre + [-104, 0, 104][index]) * MM, 104.5 * MM, { align: "center", charSpace: 0.35 });
  });
  pdf.setFillColor(...ORANGE);
  [-46, 42].forEach((x) => pdf.circle((centre + x) * MM, 100 * MM, 3 * MM, "F"));
  p.line(302, 100, centre - 158, 100, INK, 1.5);
  p.line(centre + 162, 100, brandEnd - 8, 100, INK, 1.5);

  p.fill([[0, 1532], [1032, 1532], [984, H], [0, H]], INK);
  p.fade([[1057, 1492], [W, 1492], [W, H], [983, H]], ORANGE_FADE);
  const contacts = [
    ["phone", seller.phone || CONTACT_PHONE],
    ["mail", seller.email || CONTACT_EMAIL],
    ["pin", [seller.city, seller.state].filter(Boolean).join(", ") || "Coimbatore, Tamil Nadu"],
    ["globe", (seller.website || "www.jpsmarttechlabs.com").replace(/^https?:\/\//, "").replace(/\/$/, "")],
  ];
  let size = 18;
  const total = () => contacts.reduce((sum, [, value]) => sum + 28 + p.width(value) + 18, 0);
  p.style("bold", size, WHITE);
  while (total() > 940 && size > 10) p.style("bold", (size -= 0.5), WHITE);
  let x = 63;
  contacts.forEach(([name, value]) => {
    p.image(assets.icon(name, true), x, 1557, 20, 20);
    p.text(value, x + 28, 1573);
    x += 46 + p.width(value);
  });
};

const newPdf = async (assets) => {
  const { default: JsPdf } = await import("jspdf");
  const pdf = new JsPdf({ unit: "mm", format: "a4", compress: true });
  assets.fonts.forEach(([name, data]) => {
    pdf.addFileToVFS(`${name}.ttf`, data);
    pdf.addFont(`${name}.ttf`, name, "normal", undefined, "Identity-H");
  });
  return pdf;
};

// A page with our letterhead for another document (see requestPdf.js).
export const startLetterPdf = async () => {
  const assets = await loadLetterhead();
  const pdf = await newPdf(assets);
  const p = pen(pdf);
  const drawPage = () => drawLetterhead(pdf, p, assets, {});
  drawPage();
  return {
    pdf, p, MM, LEFT, RIGHT, END: CONTENT_END, INK, MUTED, ORANGE,
    nextPage: () => {
      pdf.addPage();
      drawPage();
      return 176;
    },
    numberPages: () => numberPages(pdf, p),
  };
};

// Page numbers, only when there is more than one page.
const numberPages = (pdf, p) => {
  const pages = pdf.getNumberOfPages();
  for (let page = 1; pages > 1 && page <= pages; page += 1) {
    pdf.setPage(page);
    p.style("bold", 18, INK);
    p.text(`Page ${page} of ${pages}`, 1030, 1514, "right");
  }
};

export async function createBillPdf(bill) {
  const assets = await loadAssets(bill);
  const pdf = await newPdf(assets);

  const custom = bill.kind === "custom";
  const perGram = custom && bill.rateBy !== "piece";
  const { seller, buyer, tax } = bill;
  const quotation = Boolean(bill.quotationNumber);
  const number = bill.quotationNumber || bill.invoiceNumber;
  const title = quotation ? "QUOTATION" : tax ? "TAX INVOICE" : "BILL";
  const p = pen(pdf);
  pdf.setProperties({ title: `${title} ${number}`, author: seller.name });

  const drawPage = () => drawLetterhead(pdf, p, assets, seller);

  const nextPage = () => {
    pdf.addPage();
    drawPage();
    p.style("bold", 18, MUTED);
    p.text(`${title} ${number}, continued`, LEFT, 168);
    return 190;
  };

  drawPage();

  // ---------- title ----------
  p.style("title", 66, INK);
  p.text(title, LEFT, 222);
  const titleWidth = p.width(title);
  pdf.setFillColor(...ORANGE);
  pdf.rect(LEFT * MM, 242 * MM, (quotation ? 170 : titleWidth + 14) * MM, 6 * MM, "F");
  p.fill([[643, 174], [655, 174], [613, 245], [601, 245]], ORANGE);
  p.style("tagline", 23.5, INK);
  p.text("3D PRINTING & PROTOTYPING", 686, 203);
  p.text("SERVICES", 686, 234);

  // ---------- customer and bill details ----------
  const ROW = 37;
  const WRAP = 26;
  const measure = (rows, max) => {
    p.style("bold", 21);
    return rows.map(([label, value, icon]) => {
      const lines = p.wrap(value, max);
      return { label, icon, lines, height: ROW + (lines.length - 1) * WRAP };
    });
  };
  const customerRows = measure([
    ["Name", buyer.name, "person"],
    ["Organisation", buyer.organisation, "building"],
    ["GSTIN", buyer.gstin, "paper"],
    ["Contact No.", buyer.phone, "phone"],
    ["Email", buyer.email, "mail"],
    // Without a street there is only the country, which says nothing.
    ["Address", buyer.addressLine1 ? addressLines({ ...buyer, country: buyer.country === "India" ? "" : buyer.country }).join(", ") : "", "pin"],
  ].filter(([, value]) => value?.length), 296);
  const detailRows = billDetails(bill).map(([label, value]) => ({ label, lines: [value], height: ROW }));
  const heightOf = (rows) => rows.reduce((sum, row) => sum + row.height, 0);
  const boxTop = 336;
  const boxHeight = Math.max(heightOf(customerRows), heightOf(detailRows), ROW * 5) + 42;

  const drawBox = (x, w, tabWidth, colors, icon, heading, rows, [labelX, colonX, valueX]) => {
    p.frame(x, boxTop, w, boxHeight);
    p.fade([[x + 22, 312], [x + tabWidth - 5, 312], [x + tabWidth, 318], [x + tabWidth - 24, 362], [x + 6, 362], [x + 2, 357]], colors);
    p.image(assets.icon(icon, true), x + 31, 327, 22, 22);
    p.style("tab", 22, WHITE);
    p.text(heading, x + 65, 345.5);
    let y = boxTop + 60;
    rows.forEach((row, index) => {
      if (row.icon) p.image(assets.icon(row.icon), x + 24, y - 17, 21, 21);
      p.style("body", 21, MUTED);
      p.text(row.label, labelX, y);
      p.text(":", colonX, y);
      const room = x + w - 20 - valueX;
      row.lines.forEach((value, i) => p.fit(value, valueX, y + i * WRAP, room, ["bold", 21, INK]));
      y += row.height;
      if (row.icon || index < rows.length - 1) p.line(row.icon ? valueX : labelX - 3, y - ROW + 15, x + w - 20, y - ROW + 15);
    });
  };
  drawBox(LEFT, 531, 297, ORANGE_FADE, "person", "Customer Details", customerRows, [121, 256, 276]);
  if (quotation) drawBox(627, 441, 296, NAVY_FADE, "paper", "Quotation Details", detailRows, [650, 788, 802]);
  else drawBox(627, 441, 223, NAVY_FADE, "paper", "Bill Details", detailRows, [650, 768, 786]);

  // ---------- items ----------
  const edges = [LEFT, 128, 586, 692, 757, 846, 937, RIGHT];
  const middle = (i) => (edges[i] + edges[i + 1]) / 2;
  let y = boxTop + boxHeight + 37;
  let tableTop = y;

  const drawTableHead = () => {
    tableTop = y;
    p.fade(roundBox(LEFT, y, edges[6] - LEFT, 62, 12, [0]), [NAVY_FADE[0], [14, 34, 58]]);
    p.fade(roundBox(edges[6], y, RIGHT - edges[6], 62, 12, [1]), ORANGE_FADE);
    p.style("bold", 20, WHITE);
    ["S.No", "Item Description", "Material", "Qty"].forEach((label, i) => p.text(label, middle(i), y + 38, "center"));
    [["Weight", "(g)"], ["Rate", perGram ? "(₹ / g)" : "(₹ / pc)"], ["Total", "(₹)"]].forEach(([label, unit], i) => {
      p.style("bold", 20, WHITE);
      p.text(label, middle(i + 4), y + 28, "center");
      p.style("bold", 17, WHITE);
      p.text(unit, middle(i + 4), y + 51, "center");
    });
    y += 62;
  };
  const closeTable = () => {
    edges.slice(1, -1).forEach((x) => p.line(x, tableTop, x, y));
    p.frame(LEFT, tableTop, RIGHT - LEFT, y - tableTop);
  };
  drawTableHead();

  bill.items.forEach((item, index) => {
    p.style("bold", 21);
    const name = p.wrap(item.name, edges[2] - edges[1] - 30);
    p.style("body", 20);
    const material = p.wrap(item.material || "-", edges[3] - edges[2] - 14);
    const codes = [item.sku && `Product ID ${item.sku}`, tax && item.hsn && `HSN ${item.hsn}`].filter(Boolean).join("   ");
    const height = Math.max(name.length * 26 + (codes ? 22 : 0), material.length * 24) + 32;
    if (y + height > CONTENT_END) {
      closeTable();
      y = nextPage();
      drawTableHead();
    } else if (index) p.line(LEFT, y, RIGHT, y);

    const base = y + height / 2 + 7;
    const nameTop = base - ((name.length - 1) * 26 + (codes ? 22 : 0)) / 2;
    p.style("bold", 21);
    name.forEach((value, i) => p.text(value, edges[1] + 15, nameTop + i * 26));
    if (codes) p.fit(codes, edges[1] + 15, nameTop + (name.length - 1) * 26 + 23, edges[2] - edges[1] - 30, ["body", 16, MUTED]);
    p.fit(index + 1, middle(0), base, 50, ["bold", 20], "center");
    p.style("body", 20);
    material.forEach((value, i) => p.text(value, middle(2), base + (i - (material.length - 1) / 2) * 24, "center"));
    p.fit(item.quantity, middle(3), base, 55, ["body", 20], "center");
    p.fit(grams(item.weightGrams), middle(4), base, 78, ["body", 20], "center");
    p.fit(billRate(item, perGram), middle(5), base, 80, ["body", 20], "center");
    p.fit(billAmount(item.amountPaise, false), RIGHT - 15, base, 104, ["bold", 20], "right");
    y += height;
  });
  closeTable();

  // ---------- totals ----------
  const rows = [...(quotation ? weightRows(bill.items) : []), [perGram ? "Printed object price" : custom ? "Price" : "Product price", billAmount(bill.subtotalPaise)]];
  if (!custom || bill.shippingPaise > 0) rows.push(["Delivery charge", bill.shippingPaise > 0 ? billAmount(bill.shippingPaise) : "Free"]);
  if (bill.discountPaise > 0) rows.push(["Discount", `- ${billAmount(bill.discountPaise)}`]);
  const taxRows = !tax ? [] : [
    ["Taxable value", tax.taxablePaise],
    ...(tax.type === "CGST_SGST"
      ? [[`CGST ${tax.ratePercent / 2}%`, tax.cgstPaise], [`SGST ${tax.ratePercent / 2}%`, tax.sgstPaise]]
      : [[`IGST ${tax.ratePercent}%`, tax.igstPaise]]),
  ];

  const boxX = 589;
  const split = 920;
  const totalsHeight = rows.length * 41 + 57;
  const taxHeight = taxRows.length ? taxRows.length * 23 + 14 : 0;
  p.style("body", 20, MUTED);
  const terms = quotation ? quotationTerms(bill).map((term) => p.wrap(term, 465)) : [];
  const termsHeight = terms.length ? 70 + terms.reduce((sum, lines) => sum + lines.length * 24.5 + 7, 0) : 0;
  if (y + 46 + Math.max(totalsHeight + taxHeight, termsHeight) > SIGN_OFF) y = nextPage();
  else y += 46;
  const totalsTop = y;

  rows.forEach(([label, value], index) => {
    p.style("bold", 20);
    p.text(label, boxX + 20, y + 28);
    p.fit(value, RIGHT - 15, y + 28, RIGHT - split - 30, ["bold", 20], "right");
    if (index) p.line(boxX, y, RIGHT, y);
    y += 41;
  });
  p.line(split, totalsTop, split, y);
  p.fill(roundBox(boxX + 200, y, RIGHT - boxX - 200, 57, 12, [2]), PEACH);
  p.fade([[boxX, y], [928, y], [909, y + 57], [boxX + 12, y + 57], [boxX + 3.5, y + 53.5], [boxX, y + 45]], ORANGE_FADE);
  p.style("tab", 23, WHITE);
  p.text("Grand Total", boxX + 20, y + 37);
  p.fit(billAmount(bill.totalPaise), RIGHT - 15, y + 37, 128, ["bold", 26], "right");
  y += 57;
  p.frame(boxX, totalsTop, RIGHT - boxX, y - totalsTop);

  if (taxRows.length) {
    y += 24;
    taxRows.forEach(([label, paise], index) => {
      p.style("body", 17, MUTED);
      p.text(index ? label : `${label} (GST is included in the total)`, boxX + 20, y);
      p.text(billAmount(paise), RIGHT - 15, y, "right");
      y += 23;
    });
    y -= 10;
  }

  // Left of the totals: a quotation's terms, or the amount in words and what a
  // tax invoice must say.
  if (quotation) {
    const top = totalsTop - 4;
    p.fade([[LEFT + 20, top], [LEFT + 288, top], [LEFT + 293, top + 6], [LEFT + 269, top + 51], [LEFT + 5, top + 51], [LEFT + 1, top + 46]], ORANGE_FADE);
    p.style("tab", 21, WHITE);
    p.text("Terms & Conditions", LEFT + 31, top + 33);
    let termY = totalsTop + 74;
    terms.forEach((lines) => {
      pdf.setFillColor(...ORANGE);
      pdf.circle(80 * MM, (termY - 7) * MM, 5 * MM, "F");
      p.style("body", 20, MUTED);
      lines.forEach((value, i) => p.text(value, 99, termY + i * 24.5));
      termY += lines.length * 24.5 + 7;
    });
    y = Math.max(y, totalsTop + termsHeight);
  } else {
    p.style("body", 17, MUTED);
    p.text("Amount in words", LEFT, totalsTop + 18);
    p.style("bold", 18, INK);
    const words = p.wrap(bill.amountInWords, 480);
    words.forEach((value, i) => p.text(value, LEFT, totalsTop + 42 + i * 23));
    if (tax) {
      p.style("body", 16, MUTED);
      const noteY = totalsTop + 46 + words.length * 23;
      if (bill.placeOfSupply) p.text(`Place of supply: ${bill.placeOfSupply}`, LEFT, noteY);
      p.text("Tax payable under reverse charge: No", LEFT, noteY + (bill.placeOfSupply ? 21 : 0));
      y = Math.max(y, noteY + 24);
    }
  }

  // ---------- pictures ----------
  const shown = bill.items.map((item, index) => ({ item, picture: assets.pictures[index] })).filter(({ picture }) => picture);
  const heading = perGram && shown.length === 1 ? "Model picture" : custom ? (shown.length > 1 ? "Pictures" : "Picture") : shown.length > 1 ? "Product pictures" : "Product picture";
  const drawHeading = () => {
    pdf.setFillColor(...ORANGE);
    pdf.rect(LEFT * MM, y * MM, 6 * MM, 24 * MM, "F");
    p.style("bold", 22);
    p.text(heading, LEFT + 18, y + 20);
    y += 41;
  };
  // Name and details beside a picture, as many as the height allows.
  const drawDetails = (item, x, top, max, size, height) => {
    const lineHeight = size * 1.3;
    const end = top + height;
    p.style("bold", size, INK);
    let dy = top + size;
    const nameLines = p.wrap(item.name, max);
    nameLines.slice(0, 2).forEach((value, i) => {
      p.text(i === 1 && nameLines.length > 2 ? `${value}…` : value, x, dy);
      dy += lineHeight;
    });
    dy += size * 0.5;
    pictureDetails(item, custom).forEach(([label, value]) => {
      p.style("bold", size * 0.97, INK);
      const lines = p.wrap(value, max - size * 4.8);
      if (dy + (lines.length - 1) * lineHeight > end) return;
      lines.forEach((text, i) => p.text(text, x + size * 4.8, dy + i * lineHeight));
      p.style("body", size * 0.97, MUTED);
      p.text(label, x, dy);
      dy += lines.length * lineHeight + size * 0.2;
    });
  };

  if (shown.length === 1) {
    y += 25;
    if (y + 41 + 160 > SIGN_OFF - 20) y = nextPage();
    drawHeading();
    const [{ item, picture }] = shown;
    const height = Math.min(357, SIGN_OFF - 20 - y);
    p.frame(LEFT, y, RIGHT - LEFT, height);
    p.contain(picture, 87, y + 14, 468, height - 28);
    drawDetails(item, 588, y + 16, RIGHT - 588 - 24, 21, height - 32);
    y += height;
  } else if (shown.length > 1) {
    const CARD = 168;
    const cardWidth = (RIGHT - LEFT - 18) / 2;
    y += 25;
    if (y + 41 + CARD > CONTENT_END) y = nextPage();
    drawHeading();
    shown.forEach(({ item, picture }, index) => {
      const column = index % 2;
      if (!column && index) {
        y += CARD + 14;
        if (y + CARD > CONTENT_END) y = nextPage();
      }
      const x = LEFT + column * (cardWidth + 18);
      p.frame(x, y, cardWidth, CARD);
      p.contain(picture, x + 12, y + 12, 170, CARD - 24);
      drawDetails(item, x + 198, y + 14, cardWidth - 214, 17, CARD - 28);
    });
    y += CARD;
  }

  // ---------- thank you, authorised by ----------
  if (y > SIGN_OFF) nextPage();
  p.fill([[126, 1375], [137, 1375], [102, 1440], [91, 1440]], ORANGE);
  p.style("title", 27, INK);
  p.text("Thank You!", 148, 1398);
  p.style("body", 21, MUTED);
  p.text(quotation ? "For your interest." : "For your order.", 148, 1429);

  p.image(assets.stamp, 722, 1366, 100, 100);
  // Signed on the line, beside the seal
  if (assets.signature) p.contain(assets.signature, 832, 1350, 180, 84);
  p.line(719, 1438, 1018, 1438, INK, 1.5);
  p.style("bold", 20, INK);
  p.text("Authorised By", 828, 1461);
  p.fit(seller.name, 828, 1484, 190, ["bold", 20, INK]);

  numberPages(pdf, p);
  return pdf;
}

export async function downloadBillPdf(bill) {
  const pdf = await createBillPdf(bill);
  pdf.save(billFileName(bill));
}

// Opens a PDF in a new tab. Call it straight from the click, so the browser
// allows the tab: const show = openPdfTab(); show(await createBillPdf(bill), name)
export const openPdfTab = () => {
  const tab = window.open("", "_blank");
  return {
    show: (pdf, fileName) => {
      if (!tab) {
        pdf.save(fileName); // pop-ups are blocked
        return;
      }
      const url = URL.createObjectURL(pdf.output("blob"));
      tab.location.replace(url);
      setTimeout(() => URL.revokeObjectURL(url), 10 * 60 * 1000);
    },
    close: () => tab?.close(),
  };
};

export async function openBillPdf(loadBill) {
  const tab = openPdfTab();
  try {
    const bill = await loadBill();
    tab.show(await createBillPdf(bill), billFileName(bill));
  } catch (error) {
    tab.close();
    throw error;
  }
}
