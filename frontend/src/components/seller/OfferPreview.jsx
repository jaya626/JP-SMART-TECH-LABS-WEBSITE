import { useEffect, useRef, useState } from "react";
import { Monitor, Smartphone } from "lucide-react";
import OfferSlide from "../home/OfferSlide";
import "../../styles/seller/seller-banners.css";

// Widths of the offer card on a laptop and a phone.
const DEVICES = {
  computer: { label: "Computer", width: 1240, icon: Monitor },
  phone: { label: "Phone", width: 358, icon: Smartphone },
};

// A coupon as this page holds it -> the shape the home page gets.
export const toOfferCoupon = (coupon) => {
  const value = Number(coupon.discountValue) || 0;
  return {
    code: coupon.code.trim().toUpperCase() || "YOURCODE",
    discountType: coupon.discountType === "Percentage" ? "percentage" : "fixed",
    discountValue: Math.round(value * 100),
    minOrderPaise: Math.round((Number(coupon.minOrder) || 0) * 100),
  };
};

// How an offer will look on the home page, before it is saved. Shown at its
// real size and scaled down to fit. media: shown in place of the picture.
function OfferPreview({ banner, media, children }) {
  const [device, setDevice] = useState("computer");
  const [size, setSize] = useState({ scale: 1, height: 0 });
  const viewportRef = useRef(null);
  const stageRef = useRef(null);
  const { width } = DEVICES[device];

  useEffect(() => {
    const measure = () => {
      const room = viewportRef.current?.clientWidth || 0;
      if (!room) return;
      const scale = Math.min(1, room / width);
      setSize({ scale, height: stageRef.current.offsetHeight * scale });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(viewportRef.current);
    observer.observe(stageRef.current);
    return () => observer.disconnect();
  }, [width]);

  // Links and the copy button only look real here.
  const ignoreClicks = (event) => {
    if (!event.target.closest("a, button")) return;
    event.preventDefault();
    event.stopPropagation();
  };

  return (
    <section className="offer-preview" aria-label="Home page preview">
      <div className="offer-preview-head">
        <h4>Home page preview</h4>
        <div className="offer-preview-devices" role="group" aria-label="Preview size">
          {Object.entries(DEVICES).map(([key, { label, icon: Icon }]) => (
            <button
              key={key}
              type="button"
              className={device === key ? "active" : ""}
              aria-pressed={device === key}
              onClick={() => setDevice(key)}
            >
              <Icon size={14} /> {label}
            </button>
          ))}
        </div>
      </div>

      <div className="offer-preview-viewport" ref={viewportRef} style={{ height: size.height || undefined }}>
        <div
          className="offers-track offer-preview-stage"
          ref={stageRef}
          style={{ width, transform: `translateX(-50%) scale(${size.scale})` }}
          onClickCapture={ignoreClicks}
        >
          <OfferSlide banner={banner} media={media} />
        </div>
      </div>

      {children}
    </section>
  );
}

export default OfferPreview;
