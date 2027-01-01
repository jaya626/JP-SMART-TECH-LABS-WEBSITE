import { useState } from "react";
import { AlertCircle, Plus, Save, Trash2 } from "lucide-react";

import { saveStoreSetting } from "../../services/sellerService";
import { DEFAULT_PRICING } from "../../services/customPrintService";

// Rupees as typed <-> paise as stored.
const toRupees = (paise) => String(Math.round(Number(paise) || 0) / 100);
const toPaise = (rupees) => Math.round(Number(rupees || 0) * 100);

const ROW_LABELS = {
  weight: "Weight",
  wastage: "Wastage",
  supports: "Support weight",
  printTime: "Print time",
  materialCost: "Product price",
  machineCost: "Machine time cost",
  bulkDiscount: "Bulk discount",
  deliveryCharge: "Delivery charge",
  setupFee: "Setup fee",
};

// What one of the seller's own charges is counted by.
const CHARGE_UNITS = [
  ["hour", "Per print hour"],
  ["gram", "Per gram"],
  ["piece", "Per piece"],
  ["order", "Once per order"],
  ["percent", "% of the total"],
];
const MAX_CHARGES = 12;

const toForm = (pricing) => {
  const value = { ...DEFAULT_PRICING, ...(pricing || {}) };
  return {
    materials: value.materials.map((item) => ({ ...item, rate: toRupees(item.ratePaisePerGram) })),
    wastage: String(value.wastagePercent),
    deliveryCharge: toRupees(value.deliveryChargePaise),
    machineRate: toRupees(value.machineRatePaisePerHour),
    setupFee: toRupees(value.setupFeePaise),
    minimumPrice: toRupees(value.minimumPricePaise),
    extraCharges: (value.extraCharges || []).map((charge) => ({
      name: charge.name,
      per: charge.per,
      amount: charge.per === "percent" ? String(charge.percent) : toRupees(charge.amountPaise),
      show: charge.show !== false,
    })),
    bulkTiers: value.bulkTiers.map((tier) => ({ minQty: String(tier.minQty), percent: String(tier.percent) })),
    show: { ...DEFAULT_PRICING.show, ...value.show },
    note: value.note || "",
  };
};

/**
 * Seller > Store Management > Custom Print Pricing.
 * The rates the customise page prices STL files with, and which lines of
 * the price breakdown customers see.
 */
export default function CustomPrintPricing({ pricing, onSaved, showNotice, showError }) {
  const [form, setForm] = useState(() => toForm(pricing));
  const [saving, setSaving] = useState(false);

  const setMaterial = (name, changes) =>
    setForm((current) => ({
      ...current,
      materials: current.materials.map((item) => (item.name === name ? { ...item, ...changes } : item)),
    }));

  const setTier = (index, changes) =>
    setForm((current) => ({
      ...current,
      bulkTiers: current.bulkTiers.map((tier, i) => (i === index ? { ...tier, ...changes } : tier)),
    }));

  const setCharge = (index, changes) =>
    setForm((current) => ({
      ...current,
      extraCharges: current.extraCharges.map((charge, i) => (i === index ? { ...charge, ...changes } : charge)),
    }));

  const save = async (event) => {
    event.preventDefault();

    if (!form.materials.some((item) => item.enabled)) {
      showNotice("Keep at least one material switched on.", "error");
      return;
    }

    setSaving(true);
    try {
      const saved = await saveStoreSetting("custom_print_pricing", {
        materials: form.materials.map((item) => ({
          name: item.name,
          ratePaisePerGram: toPaise(item.rate),
          enabled: item.enabled,
        })),
        wastagePercent: Number(form.wastage),
        deliveryChargePaise: toPaise(form.deliveryCharge),
        machineRatePaisePerHour: toPaise(form.machineRate),
        setupFeePaise: toPaise(form.setupFee),
        minimumPricePaise: toPaise(form.minimumPrice),
        extraCharges: form.extraCharges.map(({ name, per, amount, show }) => ({
          name,
          per,
          show,
          ...(per === "percent" ? { percent: Number(amount) } : { amountPaise: toPaise(amount) }),
        })),
        bulkTiers: form.bulkTiers
          .filter((tier) => tier.minQty !== "" || tier.percent !== "")
          .map((tier) => ({ minQty: Number(tier.minQty), percent: Number(tier.percent) })),
        show: form.show,
        note: form.note,
      });
      setForm(toForm(saved));
      onSaved?.(saved);
      showNotice("Custom print pricing saved. The customise page uses it from now on.");
    } catch (error) {
      showError(error, "Unable to save the custom print pricing.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="store-panel">
      <div className="store-panel-heading">
        <div>
          <h2>Custom Print Pricing</h2>
          <p>Rates for STL files priced on the customise page, and the lines customers see in the price breakdown.</p>
        </div>
      </div>

      <div className="store-info-banner">
        <AlertCircle size={18} />
        <span>
          Product price = (weight + wastage) × material rate × quantity, at least the minimum price per part, less the
          bulk discount. The delivery charge is added once per quote. A machine rate, a setup fee and your own charges are
          added only if you set them. Weight comes from Bambu Studio when slicing is set up on the server, otherwise from
          an estimate.
        </span>
      </div>

      <form className="store-shipping-form custom-pricing-form" onSubmit={save}>
        <h3 className="custom-pricing-title">Material rates</h3>
        <div className="custom-pricing-materials">
          {form.materials.map((item) => (
            <div className={`custom-pricing-material${item.enabled ? "" : " off"}`} key={item.name}>
              <label className="custom-pricing-switch">
                <input
                  type="checkbox"
                  checked={item.enabled}
                  onChange={(event) => setMaterial(item.name, { enabled: event.target.checked })}
                />
                <strong>{item.name}</strong>
              </label>
              <label>
                ₹ per gram
                <input
                  type="number"
                  min="0"
                  max="1000"
                  step="0.01"
                  required
                  value={item.rate}
                  onChange={(event) => setMaterial(item.name, { rate: event.target.value })}
                />
              </label>
            </div>
          ))}
        </div>

        <h3 className="custom-pricing-title">Wastage, delivery and fees</h3>
        <div className="store-form-grid">
          <label>Wastage (% of the weight)
            <input type="number" min="0" max="100" step="0.01" required value={form.wastage}
              onChange={(event) => setForm({ ...form, wastage: event.target.value })} />
          </label>
          <label>Delivery charge per quote (₹)
            <input type="number" min="0" max="100000" step="0.01" required value={form.deliveryCharge}
              onChange={(event) => setForm({ ...form, deliveryCharge: event.target.value })} />
          </label>
          <label>Machine rate (₹ per print hour)
            <input type="number" min="0" max="10000" step="0.01" required value={form.machineRate}
              onChange={(event) => setForm({ ...form, machineRate: event.target.value })} />
          </label>
          <label>Setup fee per quote (₹)
            <input type="number" min="0" max="100000" step="0.01" required value={form.setupFee}
              onChange={(event) => setForm({ ...form, setupFee: event.target.value })} />
          </label>
          <label>Minimum price per part (₹)
            <input type="number" min="0" max="100000" step="0.01" required value={form.minimumPrice}
              onChange={(event) => setForm({ ...form, minimumPrice: event.target.value })} />
          </label>
        </div>

        <div>
          <h3 className="custom-pricing-title">Your own charges</h3>
          <p className="custom-pricing-hint">
            Add any cost to the price, such as electricity at ₹10 per print hour, packing or finishing. Each one is a line in
            the customer's price breakdown; untick Show to charge it without listing it. A machine rate or
            setup fee of 0 is not charged.
          </p>
        </div>
        <div className="custom-pricing-tiers">
          {form.extraCharges.map((charge, index) => (
            <div className="custom-pricing-tier custom-pricing-charge" key={index}>
              <label>Name
                <input type="text" maxLength={40} required placeholder="Electricity charge" value={charge.name}
                  onChange={(event) => setCharge(index, { name: event.target.value })} />
              </label>
              <label>{charge.per === "percent" ? "Percentage (%)" : "Amount (₹)"}
                <input type="number" min="0.01" max={charge.per === "percent" ? 100 : 100000} step="0.01" required
                  value={charge.amount}
                  onChange={(event) => setCharge(index, { amount: event.target.value })} />
              </label>
              <label>Charged
                <select value={charge.per} onChange={(event) => setCharge(index, { per: event.target.value })}>
                  {CHARGE_UNITS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <div className="custom-pricing-charge-end">
                <span className="custom-pricing-switch">
                  <input type="checkbox" id={`charge-show-${index}`} checked={charge.show}
                    onChange={(event) => setCharge(index, { show: event.target.checked })} />
                  <label htmlFor={`charge-show-${index}`}>Show</label>
                </span>
                <button
                  type="button"
                  className="store-icon-button"
                  aria-label={`Remove ${charge.name || `charge ${index + 1}`}`}
                  title="Remove"
                  onClick={() => setForm({ ...form, extraCharges: form.extraCharges.filter((_, i) => i !== index) })}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          ))}
          {form.extraCharges.length < MAX_CHARGES && (
            <button
              type="button"
              className="store-secondary-button"
              onClick={() => setForm({
                ...form,
                extraCharges: [...form.extraCharges, { name: "", per: "hour", amount: "", show: true }],
              })}
            >
              <Plus size={16} /> Add charge
            </button>
          )}
        </div>

        <h3 className="custom-pricing-title">Bulk discounts</h3>
        <div className="custom-pricing-tiers">
          {form.bulkTiers.map((tier, index) => (
            <div className="custom-pricing-tier" key={index}>
              <label>From quantity
                <input type="number" min="2" max="100000" step="1" required value={tier.minQty}
                  onChange={(event) => setTier(index, { minQty: event.target.value })} />
              </label>
              <label>Discount (%)
                <input type="number" min="0.01" max="90" step="0.01" required value={tier.percent}
                  onChange={(event) => setTier(index, { percent: event.target.value })} />
              </label>
              <button
                type="button"
                className="store-icon-button"
                aria-label={`Remove bulk step ${index + 1}`}
                onClick={() => setForm({ ...form, bulkTiers: form.bulkTiers.filter((_, i) => i !== index) })}
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
          {form.bulkTiers.length < 6 && (
            <button
              type="button"
              className="store-secondary-button"
              onClick={() => setForm({ ...form, bulkTiers: [...form.bulkTiers, { minQty: "", percent: "" }] })}
            >
              <Plus size={16} /> Add bulk step
            </button>
          )}
        </div>

        <h3 className="custom-pricing-title">Show customers</h3>
        <div className="custom-pricing-show">
          {Object.entries(ROW_LABELS).map(([key, label]) => (
            <label key={key} className="custom-pricing-switch">
              <input
                type="checkbox"
                checked={form.show[key]}
                onChange={(event) => setForm({ ...form, show: { ...form.show, [key]: event.target.checked } })}
              />
              {label}
            </label>
          ))}
        </div>

        <div className="store-form-grid">
          <label className="custom-pricing-note">Note under the price
            <input maxLength={300} value={form.note}
              onChange={(event) => setForm({ ...form, note: event.target.value })} />
          </label>
        </div>

        <div className="store-modal-actions">
          <button type="submit" className="store-primary-button" disabled={saving}>
            <Save size={16} /> {saving ? "Saving..." : "Save Pricing"}
          </button>
        </div>
      </form>
    </section>
  );
}
