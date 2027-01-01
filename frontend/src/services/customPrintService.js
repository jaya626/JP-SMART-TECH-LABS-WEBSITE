import api from "./api";

// ==========================================
// CUSTOMISE PAGE: seller pricing, Bambu Studio slicing, price maths
// ==========================================

// Used until the seller's pricing loads (same as the backend defaults).
export const DEFAULT_PRICING = {
  materials: [
    { name: "PLA", ratePaisePerGram: 400, enabled: true },
    { name: "PETG", ratePaisePerGram: 500, enabled: true },
    { name: "ABS", ratePaisePerGram: 450, enabled: true },
    { name: "TPU", ratePaisePerGram: 700, enabled: true },
    { name: "Nylon", ratePaisePerGram: 900, enabled: true },
    { name: "Resin", ratePaisePerGram: 1000, enabled: true },
  ],
  wastagePercent: 5,
  machineRatePaisePerHour: 0,
  setupFeePaise: 0,
  deliveryChargePaise: 6900,
  minimumPricePaise: 4000,
  // The seller's own charges: { name, per, amountPaise | percent, show }
  extraCharges: [],
  bulkTiers: [
    { minQty: 10, percent: 5 },
    { minQty: 50, percent: 10 },
    { minQty: 100, percent: 15 },
  ],
  show: {
    weight: true,
    wastage: true,
    supports: false,
    printTime: false,
    materialCost: true,
    machineCost: true,
    bulkDiscount: true,
    deliveryCharge: true,
    setupFee: true,
  },
  note: "This is an estimate. We confirm the final price after checking your files.",
};

export const getCustomPrintPricing = async () => {
  const response = await api.get("/custom-print/pricing");
  return { ...DEFAULT_PRICING, ...(response.data?.data || {}) };
};

// { available, engine, nozzles: ["0.4"], materials: ["PLA", ...] }
export const getSlicerStatus = async () => {
  const response = await api.get("/custom-print/slicer");
  return response.data?.data || { available: false, nozzles: [], materials: [] };
};

// Starts a Bambu Studio slice; returns the job { id, status, position, result, error }.
export const startSlice = async (file, { material, nozzle, layerHeight, infill }, signal) => {
  const form = new FormData();
  form.append("material", material);
  form.append("nozzle", String(nozzle));
  form.append("layerHeight", String(layerHeight));
  form.append("infill", String(infill));
  form.append("file", file);

  const response = await api.post("/custom-print/slice", form, {
    headers: { "Content-Type": "multipart/form-data" },
    timeout: 120000,
    signal,
  });
  return response.data.data;
};

export const getSliceJob = async (jobId, signal) => {
  const response = await api.get(`/custom-print/slice/${jobId}`, { signal });
  return response.data.data;
};

// ==========================================
// PRICE MATHS (all amounts in paise)
// ==========================================

// Print time for the browser estimate (the weight itself comes from the
// layer estimate in components/customization/layerEstimate.js): a typical
// Bambu deposition rate for each layer height.
const DEPOSITION_G_PER_HOUR = { 0.08: 5, 0.12: 6, 0.16: 8.5, 0.2: 11, 0.24: 13.5, 0.28: 16 };

export const printSecondsFor = (weightGrams, layerHeight) =>
  Math.round((weightGrams / (DEPOSITION_G_PER_HOUR[layerHeight] || 11)) * 3600);

export const bulkPercentFor = (quantity, tiers = []) =>
  tiers.reduce((best, tier) => (quantity >= tier.minQty ? Math.max(best, tier.percent) : best), 0);

// The seller's own charges for one piece (electricity per print hour...).
const pieceCharges = (figures, hours, pricing) => {
  const amountOf = { hour: hours, gram: figures.weightGrams, piece: 1 };
  return (pricing.extraCharges || [])
    .filter((charge) => charge.per in amountOf)
    .map((charge) => ({ name: charge.name, show: charge.show, amount: charge.amountPaise * amountOf[charge.per] }));
};

// One file: { weightGrams, printSeconds } and its settings -> price lines.
export const priceFile = (figures, settings, pricing) => {
  if (!figures) return null;
  const material = pricing.materials.find((item) => item.name === settings.material);
  const rate = material?.ratePaisePerGram ?? 0;
  const hours = figures.printSeconds / 3600;

  // The plastic that is used but not part of the print (purge, brim, skirt).
  const wastageGrams = figures.weightGrams * ((pricing.wastagePercent || 0) / 100);
  const billedGrams = figures.weightGrams + wastageGrams;
  const materialCost = billedGrams * rate;
  const machineCost = hours * pricing.machineRatePaisePerHour;
  const charges = pieceCharges(figures, hours, pricing);
  const chargesCost = charges.reduce((total, charge) => total + charge.amount, 0);
  const cost = materialCost + machineCost + chargesCost;
  const unitPrice = Math.max(pricing.minimumPricePaise, cost);
  const quantity = settings.quantity;
  const subtotal = unitPrice * quantity;
  const percent = bulkPercentFor(quantity, pricing.bulkTiers);
  const bulkDiscount = subtotal * (percent / 100);

  return {
    weightGrams: figures.weightGrams,
    wastageGrams,
    billedGrams,
    ratePaisePerGram: rate,
    printSeconds: figures.printSeconds,
    // What a small part costs on top, to reach the minimum price.
    minimumTopUp: (unitPrice - cost) * quantity,
    materialCost: materialCost * quantity,
    machineCost: machineCost * quantity,
    charges: charges.map((charge) => ({ ...charge, amount: charge.amount * quantity })),
    unitPrice,
    quantity,
    subtotal,
    bulkPercent: percent,
    bulkDiscount,
    total: subtotal - bulkDiscount,
  };
};

// Whole order: the priced files, then the delivery charge, the setup fee and
// the seller's charges per order once, then percentage charges on that sum.
export const priceOrder = (lines, pricing) => {
  const priced = lines.filter(Boolean);
  const sum = (key) => priced.reduce((total, line) => total + line[key], 0);
  const itemsTotal = sum("total");
  const setupFee = priced.length ? pricing.setupFeePaise : 0;
  const deliveryCharge = priced.length ? pricing.deliveryChargePaise || 0 : 0;
  const extra = priced.length ? pricing.extraCharges || [] : [];

  const fixed = extra
    .filter((charge) => charge.per === "order")
    .map((charge) => ({ name: charge.name, show: charge.show, amount: charge.amountPaise }));
  const beforePercent = itemsTotal + deliveryCharge + setupFee + fixed.reduce((total, charge) => total + charge.amount, 0);
  const percents = extra
    .filter((charge) => charge.per === "percent")
    .map((charge) => ({
      name: charge.name,
      show: charge.show,
      percent: charge.percent,
      amount: beforePercent * (charge.percent / 100),
    }));

  return {
    count: priced.length,
    weightGrams: priced.reduce((total, line) => total + line.weightGrams * line.quantity, 0),
    printSeconds: priced.reduce((total, line) => total + line.printSeconds * line.quantity, 0),
    materialCost: sum("materialCost"),
    machineCost: sum("machineCost"),
    subtotal: sum("subtotal"),
    bulkDiscount: sum("bulkDiscount"),
    deliveryCharge,
    setupFee,
    charges: [...fixed, ...percents],
    total: beforePercent + percents.reduce((total, charge) => total + charge.amount, 0),
  };
};

export const formatRupees = (paise) =>
  `₹${(Math.round(Number(paise) || 0) / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export const formatDuration = (seconds) => {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  if (days) return `${days}d ${hours}h`;
  if (hours) return `${hours}h ${minutes}m`;
  return `${Math.max(minutes, 1)}m`;
};
