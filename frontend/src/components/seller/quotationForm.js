// The quotation editor's fields: from the draft the API fills in, and back to
// what the API saves. Amounts are typed in rupees and stored in paise.
import { fromPaise, toDateInput, toPaise } from "../../utils/sellerFormat";
import { quotationTerms } from "../../utils/billPdf";

let nextKey = 0;
export const newLine = (line = {}) => ({
  key: (nextKey += 1),
  name: line.name || "",
  material: line.material || "",
  quantity: String(line.quantity || 1),
  price: line.unitPaise ? String(fromPaise(line.unitPaise)) : "",
  weight: line.weightGrams ? String(line.weightGrams) : "",
  productId: line.productId || null,
  imagePath: line.imagePath || null,
  hideImage: Boolean(line.hideImage),
  imageUrl: line.imageUrl || null,
  productImageUrl: line.productImageUrl || null,
});

export const toForm = (draft) => ({
  lines: draft.lines.map(newLine),
  delivery: String(fromPaise(draft.deliveryChargePaise)),
  validUntil: toDateInput(draft.validUntil),
  message: draft.message,
  terms: (draft.terms || quotationTerms({ validUntil: draft.validUntil })).join("\n"),
});

export const pictureOf = (line) => line.imageUrl || (line.hideImage ? null : line.productImageUrl);

export const lineTotal = (line) => (toPaise(line.price) || 0) * (Number(line.quantity) || 0);

export const totals = (form) => {
  const items = form.lines.reduce((sum, line) => sum + lineTotal(line), 0);
  const delivery = toPaise(form.delivery) || 0;
  return { items, delivery, total: items + delivery };
};

export const toQuotation = (form) => ({
  lines: form.lines.map((line) => ({
    name: line.name.trim(),
    material: line.material.trim(),
    quantity: Number(line.quantity),
    unitPaise: toPaise(line.price) || 0,
    weightGrams: Number(line.weight) || null,
    productId: line.productId,
    imagePath: line.imagePath,
    hideImage: line.hideImage,
  })),
  deliveryChargePaise: toPaise(form.delivery) || 0,
  // Until the end of that day in India.
  validUntil: form.validUntil ? `${form.validUntil}T23:59:59+05:30` : null,
  message: form.message.trim(),
  terms: form.terms.split("\n").map((term) => term.trim()).filter(Boolean),
});
