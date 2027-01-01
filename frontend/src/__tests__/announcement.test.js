import { describe, expect, it } from "vitest";
import { bannerAnnouncement, couponAnnouncement } from "../utils/announcement";

const coupon = {
  code: "SAVE10", description: "New year sale", discountType: "Percentage", discountValue: 10,
  minOrder: 1500, maxDiscount: 200, firstOrderOnly: true, expiryDate: "2027-01-31",
};

describe("suggested announcement", () => {
  it("lists a coupon's rules", () => {
    expect(couponAnnouncement(coupon)).toEqual({
      title: "Save 10% with SAVE10",
      message:
        "New year sale\n\nUse the code SAVE10 at checkout.\n\n" +
        "On orders of ₹1,500 or more. Save up to ₹200. For your first order. Valid until 31 January 2027.",
    });
  });

  it("leaves out rules the coupon does not have", () => {
    const plain = { code: "FLAT", discountType: "Fixed", discountValue: 100, minOrder: 0, maxDiscount: 0 };
    expect(couponAnnouncement(plain)).toEqual({
      title: "Save ₹100 with FLAT", message: "Use the code FLAT at checkout.",
    });
  });

  it("uses an offer's own words, and always has some text", () => {
    expect(bannerAnnouncement({ title: "Festive sale", subtitle: "Up to 20% off" }, null)).toEqual({
      title: "Festive sale", message: "Up to 20% off",
    });
    const bare = bannerAnnouncement({ title: "", subtitle: "" }, null);
    expect(bare.title.length).toBeGreaterThan(3);
    expect(bare.message.length).toBeGreaterThan(5);
  });
});
