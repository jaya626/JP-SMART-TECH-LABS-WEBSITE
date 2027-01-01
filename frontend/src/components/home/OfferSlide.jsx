import { useState } from "react";
import { Link } from "react-router-dom";
import { isBannerShape } from "../../utils/bannerImage";
import SmartImage from "../common/SmartImage";
import "./OffersCarousel.css";

const formatRupees = (paise) =>
  `₹${(Number(paise || 0) / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

// "10% OFF" or "₹200 OFF", plus a minimum order note.
const couponSummary = (coupon) => {
  const off = coupon.discountType === "percentage"
    ? `${coupon.discountValue / 100}% OFF`
    : `${formatRupees(coupon.discountValue)} OFF`;
  return coupon.minOrderPaise > 0 ? `${off} on orders above ${formatRupees(coupon.minOrderPaise)}` : off;
};

function SlideLink({ href, className, children }) {
  if (href.startsWith("/")) {
    return <Link to={href} className={className}>{children}</Link>;
  }
  return (
    <a href={href} className={className} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

function CouponCode({ code }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <button type="button" className="offer-code" onClick={copy} aria-label={`Copy coupon code ${code}`}>
      <span className="offer-code-label">Code</span>
      <strong>{code}</strong>
      <span className="offer-code-action" aria-live="polite">{copied ? "Copied!" : "Copy"}</span>
    </button>
  );
}

// Pictures placed with the seller's banner editor have the frame's shape and
// fill it. Older ones of another shape are shown whole.
function OfferImage({ src, alt, eager }) {
  const [fills, setFills] = useState(false);

  return (
    <SmartImage
      sizes="(max-width: 1100px) 100vw, 1100px"
      className={`offer-image ${fills ? "is-fitted" : ""}`}
      src={src}
      alt={alt}
      onLoad={({ currentTarget }) =>
        setFills(isBannerShape(currentTarget.naturalWidth / currentTarget.naturalHeight))}
      loading={eager ? "eager" : "lazy"}
      fetchPriority={eager ? "high" : "auto"}
      decoding="async"
    />
  );
}

// One offer, as shoppers see it. The seller's preview uses it too, so both
// always look the same; media replaces the picture there.
function OfferSlide({ banner, media, eager = false, ...rest }) {
  return (
    <article className="offer-slide" {...rest}>
      <div className="offer-content">
        {banner.coupon && (banner.title || banner.subtitle) && (
          <div className="offer-kicker">
            {banner.title && <strong>{banner.title}</strong>}
            {banner.subtitle && <span>{banner.subtitle}</span>}
          </div>
        )}
        <h3>{banner.coupon ? couponSummary(banner.coupon) : banner.title || "Special offer"}</h3>
        {!banner.coupon && banner.subtitle && <p className="offer-note">{banner.subtitle}</p>}
        <p className="offer-note">
          <strong>Bulk orders:</strong> 20+ pieces? <Link to="/bulk-order">Ask for bulk pricing</Link>
        </p>
      </div>

      <div className="offer-actions">
        {banner.coupon && <CouponCode code={banner.coupon.code} />}
        <SlideLink href={banner.linkUrl || "/shop"} className="offer-button">
          {banner.buttonLabel || "Shop now"} <span aria-hidden="true">→</span>
        </SlideLink>
      </div>

      <div className="offer-media">
        {media || <OfferImage src={banner.imageUrl} alt={banner.title || "Special offer"} eager={eager} />}
      </div>
    </article>
  );
}

export default OfferSlide;
