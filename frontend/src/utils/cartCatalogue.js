// Cart catalogue (A4 PDF): every product in the customer's cart with its
// photo, category, material, price and quantity, drawn in the browser.
// jsPDF is loaded only when the catalogue is downloaded.
//
// The built-in PDF fonts have no rupee sign, so amounts use "Rs.".

import { CONTACT_CITY, CONTACT_EMAIL, CONTACT_PHONE } from "../data/contact";

const rupees = (paise) =>
  `Rs. ${(Number(paise || 0) / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const INK = [15, 23, 42];
const MUTED = [100, 116, 139];
const LINE = [226, 232, 240];
const BAND = [248, 250, 252];
const ORANGE = [255, 85, 0];

// Any image the browser can show becomes a JPEG data URL jsPDF can embed
// (it does not read every format, e.g. some WebP files). Null if it fails.
const loadImageAsJpeg = (url) =>
  new Promise((resolve) => {
    if (!url) {
      resolve(null);
      return;
    }
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => {
      try {
        const scale = Math.min(1, 600 / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve({ data: canvas.toDataURL("image/jpeg", 0.85), width: canvas.width, height: canvas.height });
      } catch {
        resolve(null); // the image host does not allow reading the pixels
      }
    };
    image.onerror = () => resolve(null);
    image.src = url;
  });

/**
 * items: [{ productId, name, category, material, image, quantity, unitPaise, linePaise, unavailable }]
 */
export async function downloadCartCatalogue(items, { subtotalPaise = 0 } = {}) {
  const JsPdf = (await import("jspdf")).default;
  const pdf = new JsPdf({ unit: "mm", format: "a4" });
  const [logo, ...photos] = await Promise.all([
    loadImageAsJpeg("/brand/jp-mark-v3-512.png"),
    ...items.map((item) => loadImageAsJpeg(item.image)),
  ]);

  const W = 210;
  const H = 297;
  const M = 14;
  const right = W - M;
  const origin = window.location.origin;
  const today = new Date().toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric" });
  let page = 1;

  const text = (value, x, y, options = {}) => pdf.text(String(value ?? ""), x, y, options);
  const font = (size, style = "normal", color = INK) => {
    pdf.setFont("helvetica", style);
    pdf.setFontSize(size);
    pdf.setTextColor(...color);
  };

  const drawHeader = () => {
    if (logo) {
      const h = 14;
      pdf.addImage(logo.data, "JPEG", M, 12, (logo.width / logo.height) * h, h);
    }
    const sx = logo ? M + 24 : M;
    font(14, "bold");
    text("JP SMART TECH LABS", sx, 18);
    font(8.5, "normal", MUTED);
    text(CONTACT_CITY, sx, 23);

    font(16, "bold");
    text("Product catalogue", right, 18, { align: "right" });
    font(8.5, "normal", MUTED);
    text(`Prepared ${today}`, right, 23, { align: "right" });

    pdf.setFillColor(...ORANGE);
    pdf.rect(M, 30, W - 2 * M, 0.8, "F");
    return 38;
  };

  const drawFooter = () => {
    pdf.setDrawColor(...LINE);
    pdf.line(M, H - 13, right, H - 13);
    font(7.5, "normal", MUTED);
    text(`${CONTACT_PHONE}  |  ${CONTACT_EMAIL}  |  ${origin}`, W / 2, H - 8, { align: "center" });
    text(String(page), right, H - 8, { align: "right" });
  };

  let y = drawHeader();
  font(9, "normal", MUTED);
  text(
    `${items.length} ${items.length === 1 ? "product" : "products"} from your cart. Prices are current as of the date above and may change.`,
    M,
    y,
  );
  y += 7;

  const CARD_H = 42;
  const IMG = 34;

  items.forEach((item, index) => {
    if (y + CARD_H > H - 18) {
      drawFooter();
      pdf.addPage();
      page += 1;
      y = drawHeader();
    }

    pdf.setFillColor(...BAND);
    pdf.setDrawColor(...LINE);
    pdf.roundedRect(M, y, W - 2 * M, CARD_H - 4, 2, 2, "FD");

    // photo, fitted inside a square
    const ix = M + 3;
    const iy = y + 2;
    pdf.setFillColor(255, 255, 255);
    pdf.rect(ix, iy, IMG, IMG, "F");
    const photo = photos[index];
    if (photo) {
      const ratio = photo.width / photo.height;
      const w = ratio >= 1 ? IMG : IMG * ratio;
      const h = ratio >= 1 ? IMG / ratio : IMG;
      pdf.addImage(photo.data, "JPEG", ix + (IMG - w) / 2, iy + (IMG - h) / 2, w, h);
    } else {
      font(8, "normal", MUTED);
      text("No photo", ix + IMG / 2, iy + IMG / 2 + 1, { align: "center" });
    }

    const tx = ix + IMG + 6;
    const textW = right - 52 - tx;
    font(8, "bold", MUTED);
    text([item.category, item.material].filter(Boolean).join("  /  ").toUpperCase(), tx, y + 9);
    font(12, "bold");
    const nameLines = pdf.splitTextToSize(item.name, textW).slice(0, 2);
    text(nameLines, tx, y + 15.5);
    const afterName = y + 15.5 + nameLines.length * 5;
    font(9, "normal", MUTED);
    text(
      item.unavailable ? "Currently unavailable" : `Unit price: ${rupees(item.unitPaise)}   Qty: ${item.quantity}`,
      tx,
      afterName + 2,
    );
    if (item.productId && !item.unavailable) {
      font(8.5, "normal", [194, 65, 12]);
      pdf.textWithLink("View product online", tx, afterName + 8, { url: `${origin}/product/${item.productId}` });
    }

    font(8, "normal", MUTED);
    text("Line total", right - 4, y + 9, { align: "right" });
    font(13, "bold");
    text(item.unavailable ? "-" : rupees(item.linePaise), right - 4, y + 16, { align: "right" });

    y += CARD_H;
  });

  // total
  if (y + 18 > H - 18) {
    drawFooter();
    pdf.addPage();
    page += 1;
    y = drawHeader();
  }
  pdf.setDrawColor(...LINE);
  pdf.line(M, y, right, y);
  font(10, "normal", MUTED);
  text("Subtotal (shipping is added at checkout)", M, y + 8);
  font(14, "bold");
  text(rupees(subtotalPaise), right, y + 8.5, { align: "right" });

  drawFooter();
  pdf.save(`JP-Smart-Tech-Labs-catalogue-${new Date().toISOString().slice(0, 10)}.pdf`);
}
