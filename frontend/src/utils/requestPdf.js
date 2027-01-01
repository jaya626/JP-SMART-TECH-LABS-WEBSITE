// What a customer sent with a request, as an A4 PDF on our letterhead.
// Measured in the same design "px" as the bill (billPdf.js).

import { startLetterPdf } from "./billPdf";
import { safeFileName } from "./orderDocuments";
import { loadPdfImage } from "./pdfImage";
import { formatRupees } from "./sellerFormat";

export const requestPdfName = (number) => `Request_${safeFileName(number)}.pdf`;

// photos: links to the customer's photos, by the index of the file.
export async function createRequestPdf(details, photos = {}) {
  const shown = details.files.filter((file) => photos[file.index]);
  const [page, ...pictures] = await Promise.all([
    startLetterPdf(),
    ...shown.map((file) => loadPdfImage(photos[file.index], { max: 1000 })),
  ]);
  const { pdf, p, MM, LEFT, RIGHT, END, INK, MUTED, ORANGE } = page;
  const WIDTH = RIGHT - LEFT;
  let y = 222;
  const room = (height) => {
    if (y + height > END) y = page.nextPage();
  };

  pdf.setProperties({ title: `Request ${details.number}` });
  p.style("title", 50, INK);
  p.text("REQUEST DETAILS", LEFT, y);
  pdf.setFillColor(...ORANGE);
  pdf.rect(LEFT * MM, 240 * MM, 170 * MM, 6 * MM, "F");
  p.fit(details.number, RIGHT, y - 16, 420, ["bold", 24, INK], "right");
  p.fit(`From the ${details.source.toLowerCase()} page`, RIGHT, y + 12, 420, ["body", 19, MUTED], "right");
  y = 292;
  p.style("bold", 26, INK);
  p.wrap(details.title, WIDTH).slice(0, 3).forEach((line) => {
    p.text(line, LEFT, y);
    y += 33;
  });

  const heading = (label) => {
    room(110);
    y += 22;
    pdf.setFillColor(...ORANGE);
    pdf.rect(LEFT * MM, y * MM, 6 * MM, 24 * MM, "F");
    p.style("bold", 22, INK);
    p.text(label, LEFT + 18, y + 20);
    y += 58;
  };
  const rows = (list, x = LEFT) => list.forEach(([label, value]) => {
    p.style("bold", 20, INK);
    const lines = p.wrap(value, RIGHT - x - 200);
    room(lines.length * 27 + 8);
    p.style("body", 20, MUTED);
    p.text(label, x, y);
    p.style("bold", 20, INK);
    lines.forEach((line, index) => p.text(line, x + 200, y + index * 27));
    y += lines.length * 27 + 8;
  });
  const paragraph = (text) => {
    p.style("body", 20, INK);
    text.split("\n").flatMap((part) => (part.trim() ? p.wrap(part, WIDTH) : [""])).forEach((line) => {
      room(28);
      p.style("body", 20, INK);
      p.text(line, LEFT, y);
      y += 27;
    });
  };

  heading("Customer");
  rows(details.customer);
  heading("Request");
  rows(details.project);

  if (details.items.length) {
    heading("Products");
    const columns = [LEFT + 12, 690, 830, 930, RIGHT - 12];
    const row = (cells, font, color) => {
      p.style(font, 19, color);
      const name = p.wrap(cells[0], 520);
      room(name.length * 25 + 16);
      name.forEach((line, index) => p.text(line, columns[0], y + index * 25));
      cells.slice(1).forEach((cell, index) => p.text(cell, columns[index + 1], y, "right"));
      y += (name.length - 1) * 25 + 12;
      p.line(LEFT, y, RIGHT, y);
      y += 28;
    };
    row(["Product", "Pieces", "Shop price", "Offer", "Total"], "body", MUTED);
    details.items.forEach((item) => row([
      item.name, String(item.quantity), formatRupees(item.pricePaise),
      item.discountPercent ? `${item.discountPercent}%` : "-", formatRupees(item.totalPaise),
    ], "bold", INK));
    row(["Total shown to the customer, without delivery", "", "", "", formatRupees(details.itemsTotal)], "bold", INK);
  }

  if (details.description) {
    heading("What the customer wrote");
    paragraph(details.description);
  }
  if (details.notes) {
    heading("Notes");
    paragraph(details.notes);
  }

  if (details.files.length) {
    heading(`Files (${details.files.length})`);
    details.files.forEach((file) => {
      p.style("bold", 20, INK);
      const name = p.wrap([file.name, file.size && `(${file.size})`].filter(Boolean).join("  "), WIDTH);
      room(name.length * 27 + 8);
      name.forEach((line) => {
        p.text(line, LEFT, y);
        y += 27;
      });
      if (file.rows.length) {
        p.style("body", 19, MUTED);
        p.wrap(file.rows.map(([label, value]) => `${label}: ${value}`).join("   "), WIDTH).forEach((line) => {
          room(27);
          p.style("body", 19, MUTED);
          p.text(line, LEFT, y);
          y += 26;
        });
      }
      y += 8;
    });
  }

  const ready = pictures.map((picture, index) => ({ picture, name: shown[index].name })).filter(({ picture }) => picture);
  if (ready.length) {
    const width = (WIDTH - 18) / 2;
    const height = 340;
    room(height + 90);
    heading("Photos");
    y -= 20;
    ready.forEach(({ picture, name }, index) => {
      const column = index % 2;
      if (!column) room(height);
      const x = LEFT + column * (width + 18);
      p.frame(x, y, width, height);
      p.contain(picture, x + 12, y + 12, width - 24, height - 60);
      p.fit(name, x + width / 2, y + height - 16, width - 30, ["body", 17, MUTED], "center");
      if (column || index === ready.length - 1) y += height + 16;
    });
  }

  page.numberPages();
  return pdf;
}
