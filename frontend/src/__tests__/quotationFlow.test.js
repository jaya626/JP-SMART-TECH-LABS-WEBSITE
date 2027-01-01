import { describe, expect, test } from "vitest";
import { lineTotal, pictureOf, toForm, toQuotation, totals } from "../components/seller/quotationForm";
import { billRate, quotationTerms, weightRows } from "../utils/billPdf";
import { requestDetails } from "../utils/requestDetails";

const draft = {
  lines: [
    { name: "Gear", material: "PLA", quantity: 4, unitPaise: 11575, weightGrams: 73.6, imagePath: "a", imageUrl: "x" },
    { name: "Lamp", quantity: 1, unitPaise: 0, productId: "p", productImageUrl: "shop" },
  ],
  deliveryChargePaise: 6900, validUntil: "2027-01-08T12:00:00Z", message: "", terms: null,
};

describe("the quotation editor's form", () => {
  test("keeps the amounts exact from paise to rupees and back", () => {
    const form = toForm(draft);
    expect(lineTotal(form.lines[0])).toBe(46300);
    expect(totals(form)).toEqual({ items: 46300, delivery: 6900, total: 53200 });
    const sent = toQuotation(form);
    expect(sent.lines[0]).toMatchObject({ name: "Gear", quantity: 4, unitPaise: 11575, weightGrams: 73.6, imagePath: "a" });
    expect(sent).toMatchObject({ deliveryChargePaise: 6900, validUntil: "2027-01-08T23:59:59+05:30" });
    expect(sent.terms).toHaveLength(4);
  });

  test("a shop product shows its photo until the seller removes it", () => {
    const line = toForm(draft).lines[1];
    expect(pictureOf(line)).toBe("shop");
    expect(pictureOf({ ...line, hideImage: true })).toBeNull();
  });
});

describe("the quotation PDF", () => {
  test("adds up the weight of every item, and prices other work per piece", () => {
    const items = [{ weightGrams: 73.6, wastageGrams: 3.68, wastagePercent: 5 }, { weightGrams: 52, wastageGrams: 2.6, wastagePercent: 5 }];
    expect(weightRows(items)).toEqual([["Weight", "125.6 g"], ["Wastage (5%)", "6.28 g"]]);
    expect(billRate({ unitPaise: 5865, amountPaise: 879750, weightGrams: 0 }, false)).toBe("58.65");
    expect(quotationTerms({ terms: ["Mine"] })).toEqual(["Mine"]);
  });
});

describe("the request card and its PDF", () => {
  const request = (requirements, extra) => ({ request_number: "CR-1", title: "T", submitted_at: "2027-01-01T05:00:00Z", customer: { name: "Asha", phone: "1" }, requirements, ...extra });

  test("lists what the customer filled in and leaves the rest out", () => {
    const { customer, project } = requestDetails(request({ service: "bulk-order", quantity: 5, bulk: { phone: "2", companyName: "College", referenceLink: "https://x.in" } }));
    expect(customer).toEqual([["Name", "Asha"], ["Phone", "2"], ["Other phone", "1"], ["Organisation", "College"]]);
    expect(project.map(([label]) => label)).toEqual(["Sent from", "Sent on", "Service", "Quantity", "Reference link"]);
  });

  test("gives each model its print options, and a single file its name", () => {
    const { files } = requestDetails(request({ files: [{ name: "a.stl", infill: 20, quantity: 2, weightGrams: 10 }, { name: "b.JPG" }] }));
    expect(files[0].rows).toEqual([["Infill", "20%"], ["Quantity", 2], ["Weight", "20 g"]]);
    expect(files[1]).toMatchObject({ photo: true, rows: [] });
    expect(requestDetails(request({ fileSize: 2048 }, { attachment_path: "u/r/c.pdf" })).files[0]).toMatchObject({ name: "c.pdf", size: "2 KB" });
  });
});
