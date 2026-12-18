// Number format for rupee amounts: whole rupees without decimals (₹199),
// anything with paise always with two (₹1,573.20, never ₹1,573.2).
export const rupeeDigits = (rupees) => {
  const exact = Math.round(Number(rupees || 0) * 100);
  return exact % 100 === 0
    ? { minimumFractionDigits: 0, maximumFractionDigits: 0 }
    : { minimumFractionDigits: 2, maximumFractionDigits: 2 };
};

export const formatRupeeAmount = (rupees) =>
  Number(rupees || 0).toLocaleString("en-IN", rupeeDigits(rupees));
