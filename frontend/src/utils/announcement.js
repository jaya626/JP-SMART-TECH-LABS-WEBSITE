// The text suggested when a seller announces a coupon or a home page offer.

const rupees = (value) => `₹${Number(value).toLocaleString("en-IN")}`;
const day = (value) =>
  new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });

const couponLines = (coupon) => [
  `Use the code ${coupon.code} at checkout.`,
  [
    coupon.minOrder > 0 && `On orders of ${rupees(coupon.minOrder)} or more.`,
    coupon.discountType === "Percentage" && coupon.maxDiscount > 0 && `Save up to ${rupees(coupon.maxDiscount)}.`,
    coupon.firstOrderOnly && "For your first order.",
    coupon.expiryDate && `Valid until ${day(`${coupon.expiryDate}T12:00:00+05:30`)}.`,
  ].filter(Boolean).join(" "),
];

const discount = (coupon) =>
  coupon.discountType === "Percentage" ? `${coupon.discountValue}%` : rupees(coupon.discountValue);

const join = (lines) => lines.filter(Boolean).join("\n\n");

export const couponAnnouncement = (coupon) => ({
  title: `Save ${discount(coupon)} with ${coupon.code}`,
  message: join([coupon.description, ...couponLines(coupon)]),
});

// coupon: the one shown on the offer, when it can be used now.
export const bannerAnnouncement = (banner, coupon) => ({
  title: banner.title || (coupon ? `Save ${discount(coupon)} with ${coupon.code}` : "A new offer for you"),
  message:
    join([
      banner.subtitle,
      ...(coupon ? couponLines(coupon) : []),
      banner.endsAt && !coupon?.expiryDate && `Ends on ${day(banner.endsAt)}.`,
    ]) || "See our latest offer on the website.",
});
