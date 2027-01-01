import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Eye, ImagePlus, Loader2, Plus, Send, Trash2 } from "lucide-react";

import {
  getQuotationDraft, previewQuotation, updateCustomRequest, uploadQuotationImage,
} from "../../services/sellerService";
import { getApiErrorMessage } from "../../services/api";
import { openBillPdf } from "../../utils/billPdf";
import { addressLines } from "../../utils/orderDocuments";
import { loadPdfImage } from "../../utils/pdfImage";
import { formatDate, formatRupees, toDateInput } from "../../utils/sellerFormat";
import { lineTotal, newLine, pictureOf, toForm, toQuotation, totals } from "./quotationForm";
import "../../styles/seller/quotation-editor.css";

const rupees = (paise) => formatRupees(paise, { decimals: paise % 100 !== 0 });

// Phone photos are large and in many formats: sent as a smaller JPG.
const asJpg = async (file) => {
  const url = URL.createObjectURL(file);
  try {
    const picture = await loadPdfImage(url, { max: 1600 });
    if (!picture) throw new Error("This picture can't be opened. Choose a JPG, PNG or WebP photo.");
    const blob = await (await fetch(picture.data)).blob();
    return new File([blob], "picture.jpg", { type: "image/jpeg" });
  } finally {
    URL.revokeObjectURL(url);
  }
};

/**
 * The quotation for a request, laid out like the PDF and filled in from what
 * the customer sent. The seller changes what is needed, previews and sends it.
 */
export default function QuotationEditor({ request, onClose, onSent }) {
  const [draft, setDraft] = useState(null);
  const [form, setForm] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(""); // "preview" | "send" | key of the line getting a picture
  const changed = useRef(false);

  useEffect(() => {
    let active = true;
    getQuotationDraft(request.id).then(
      (data) => {
        if (!active) return;
        setDraft(data);
        setForm(toForm(data));
      },
      (loadError) => active && setError(getApiErrorMessage(loadError, "Unable to open the quotation."))
    );
    return () => { active = false; };
  }, [request.id]);

  // Refreshing or closing the tab would lose what was typed.
  useEffect(() => {
    const warn = (event) => changed.current && event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  const close = () => {
    if (busy) return;
    if (changed.current && !window.confirm("Close without sending? Your changes will be lost.")) return;
    onClose();
  };

  const change = (changes) => {
    changed.current = true;
    setError("");
    setForm((current) => ({ ...current, ...(typeof changes === "function" ? changes(current) : changes) }));
  };
  const changeLine = (key, changes) =>
    change((current) => ({ lines: current.lines.map((line) => (line.key === key ? { ...line, ...changes } : line)) }));

  const addPicture = async (key, file) => {
    if (!file) return;
    setBusy(key);
    setError("");
    try {
      changeLine(key, await uploadQuotationImage(request.id, await asJpg(file)));
    } catch (uploadError) {
      setError(getApiErrorMessage(uploadError, uploadError.message || "Unable to add the picture."));
    } finally {
      setBusy("");
    }
  };

  const preview = async () => {
    setBusy("preview");
    setError("");
    try {
      await openBillPdf(() => previewQuotation(request.id, toQuotation(form)));
    } catch (previewError) {
      setError(getApiErrorMessage(previewError, "Unable to make the preview."));
    } finally {
      setBusy("");
    }
  };

  const send = async (event) => {
    event.preventDefault();
    const { total } = totals(form);
    if (!window.confirm(`Send this quotation of ${rupees(total)} to ${draft.buyer.name}?`)) return;

    setBusy("send");
    setError("");
    try {
      onSent(await updateCustomRequest(request.id, { status: "quoted", quotation: toQuotation(form) }));
    } catch (sendError) {
      setError(getApiErrorMessage(sendError, "Unable to send the quotation."));
      setBusy("");
    }
  };

  const sum = form && totals(form);
  const buyer = draft?.buyer;

  return (
    <>
      <button type="button" className="request-back" onClick={close}>
        <ArrowLeft size={17} /> Back to the request
      </button>
      {!form ? (
        <div className="quotation-loading">
          {error ? <p role="alert">{error}</p> : <p><Loader2 size={20} className="quotation-spin" /> Filling in the quotation...</p>}
        </div>
      ) : (
        <form className="quotation-editor" onSubmit={send}>
          <div className="quotation-bar">
            <h1>Respond to {request.number}</h1>
            <span>Filled in from the customer's request. Change anything you need, then send.</span>
          </div>

          {draft.response?.answer === "changes" && (
            <p className="quotation-asked"><strong>The customer asked:</strong> {draft.response.message}</p>
          )}

          <div className="quotation-paper">
            <header>
              <img src="/brand/jp-logo-v3-mark.png" alt="" />
              <b>SMART TECH LABS</b>
            </header>
            <h2>QUOTATION</h2>

            <div className="quotation-boxes">
              <section>
                <h3>Customer Details</h3>
                <dl>
                  {[
                    ["Name", buyer.name],
                    ["Organisation", buyer.organisation],
                    ["GSTIN", buyer.gstin],
                    ["Contact No.", buyer.phone],
                    ["Email", buyer.email],
                    ["Address", buyer.addressLine1 ? addressLines({ ...buyer, country: "" }).join(", ") : ""],
                  ].filter(([, value]) => value).map(([label, value]) => (
                    <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
                  ))}
                </dl>
              </section>
              <section className="navy">
                <h3>Quotation Details</h3>
                <dl>
                  <div><dt>Quotation No.</dt><dd>{draft.quotationNumber}</dd></div>
                  <div><dt>Date</dt><dd>{formatDate(new Date())}</dd></div>
                  <div>
                    <dt><label htmlFor="quotation-valid">Valid Until</label></dt>
                    <dd>
                      <input id="quotation-valid" type="date" min={toDateInput(new Date())} value={form.validUntil}
                        onChange={(event) => change({ validUntil: event.target.value })} />
                    </dd>
                  </div>
                </dl>
              </section>
            </div>

            <div className="quotation-lines" role="table" aria-label="Items">
              <div className="quotation-line head" role="row">
                {["Picture", "Item description", "Material", "Qty", "Weight (g)", "Price each (₹)", "Total (₹)", ""].map((label) => (
                  <span role="columnheader" key={label}>{label}</span>
                ))}
              </div>
              {form.lines.map((line, index) => {
                const picture = pictureOf(line);
                const field = (key, label, props) => (
                  <label role="cell" className={`cell-${key}`}>
                    <span>{label}</span>
                    <input aria-label={`${label}, item ${index + 1}`} value={line[key]}
                      onChange={(event) => changeLine(line.key, { [key]: event.target.value })} {...props} />
                  </label>
                );
                return (
                  <div className="quotation-line" role="row" key={line.key}>
                    <div role="cell" className="cell-picture">
                      <label className={picture ? "has-picture" : ""} title={picture ? "Change the picture" : "Add a picture"}>
                        {busy === line.key ? <Loader2 size={18} className="quotation-spin" />
                          : picture ? <img src={picture} alt="" /> : <ImagePlus size={20} />}
                        <input type="file" accept="image/*" disabled={Boolean(busy)}
                          aria-label={`${picture ? "Change" : "Add"} picture, item ${index + 1}`}
                          onChange={(event) => {
                            addPicture(line.key, event.target.files[0]);
                            event.target.value = "";
                          }} />
                      </label>
                      {picture && (
                        <button type="button" onClick={() => changeLine(line.key, { imagePath: null, imageUrl: null, hideImage: true })}>
                          Remove
                        </button>
                      )}
                    </div>
                    {field("name", "Item description", { required: true, maxLength: 200 })}
                    {field("material", "Material", { maxLength: 100 })}
                    {field("quantity", "Qty", { type: "number", min: 1, max: 100000, step: 1, required: true })}
                    {field("weight", "Weight (g)", { type: "number", min: 0, step: "0.01", placeholder: "-" })}
                    {field("price", "Price each (₹)", { type: "number", min: 0, step: "0.01", required: true, placeholder: "0" })}
                    <strong role="cell" className="cell-total"><span>Total</span>{rupees(lineTotal(line))}</strong>
                    <div role="cell" className="cell-remove">
                      <button type="button" disabled={form.lines.length === 1} aria-label={`Remove item ${index + 1}`}
                        onClick={() => change((current) => ({ lines: current.lines.filter(({ key }) => key !== line.key) }))}>
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            <button type="button" className="quotation-add" disabled={form.lines.length >= 30}
              onClick={() => change((current) => ({ lines: [...current.lines, newLine()] }))}>
              <Plus size={16} /> Add item
            </button>

            <div className="quotation-end">
              <label>
                <span className="quotation-tab">Terms &amp; Conditions</span>
                <textarea rows={5} value={form.terms} onChange={(event) => change({ terms: event.target.value })} />
                <small>One on each line</small>
              </label>
              <dl>
                <div><dt>Items</dt><dd>{rupees(sum.items)}</dd></div>
                <div>
                  <dt><label htmlFor="quotation-delivery">Delivery charge (₹)</label></dt>
                  <dd>
                    <input id="quotation-delivery" type="number" min="0" step="0.01" value={form.delivery}
                      onChange={(event) => change({ delivery: event.target.value })} />
                  </dd>
                </div>
                <div className="grand"><dt>Grand Total</dt><dd>{rupees(sum.total)}</dd></div>
              </dl>
            </div>
          </div>

          <label className="quotation-message">
            Message to the customer (optional, shown with the quotation)
            <textarea rows={2} maxLength={1000} value={form.message} placeholder="e.g. We can deliver in 5 days."
              onChange={(event) => change({ message: event.target.value })} />
          </label>

          <div className="quotation-actions">
            {error && <p role="alert">{error}</p>}
            <button type="button" className="custom-secondary-button" onClick={preview} disabled={Boolean(busy)}>
              {busy === "preview" ? <Loader2 size={16} className="quotation-spin" /> : <Eye size={16} />} Preview PDF
            </button>
            <button type="submit" className="custom-primary-button" disabled={Boolean(busy)}>
              {busy === "send" ? <Loader2 size={16} className="quotation-spin" /> : <Send size={16} />} Confirm and send
            </button>
          </div>
        </form>
      )}
    </>
  );
}
