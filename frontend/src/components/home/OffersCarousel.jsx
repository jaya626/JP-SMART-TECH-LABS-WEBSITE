import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { getPromoBanners } from "../../services/promotionService";
import "./OffersCarousel.css";

const AUTOPLAY_MS = 5500;

const formatRupees = (paise) =>
  `₹${(Number(paise || 0) / 100).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

// "10% OFF" or "₹200 OFF", plus a minimum order note.
const couponSummary = (coupon) => {
  if (!coupon) return "";
  const off = coupon.discountType === "percentage"
    ? `${coupon.discountValue / 100}% OFF`
    : `${formatRupees(coupon.discountValue)} OFF`;
  return coupon.minOrderPaise > 0 ? `${off} on orders above ${formatRupees(coupon.minOrderPaise)}` : off;
};

function SlideLink({ href, className, children }) {
  if (!href) return null;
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

// Offer and coupon slides managed by the seller (Seller > Coupons > Home page offers).
// Hidden when there are no active offers.
function OffersCarousel() {
  const [banners, setBanners] = useState([]);
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const trackRef = useRef(null);

  useEffect(() => {
    let alive = true;
    getPromoBanners()
      .then((items) => alive && setBanners(items.filter((item) => item.imageUrl)))
      .catch(() => alive && setBanners([]));
    return () => {
      alive = false;
    };
  }, []);

  const goTo = useCallback((index) => {
    const track = trackRef.current;
    if (!track || banners.length === 0) return;
    const next = (index + banners.length) % banners.length;
    track.scrollTo({ left: next * track.clientWidth, behavior: "smooth" });
    setActive(next);
  }, [banners.length]);

  // Keep the dots in step when the visitor swipes.
  const onScroll = () => {
    const track = trackRef.current;
    if (!track) return;
    const index = Math.round(track.scrollLeft / Math.max(track.clientWidth, 1));
    if (index !== active) setActive(index);
  };

  useEffect(() => {
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (banners.length < 2 || paused || reduced) return undefined;
    const timer = window.setInterval(() => goTo(active + 1), AUTOPLAY_MS);
    return () => window.clearInterval(timer);
  }, [active, banners.length, goTo, paused]);

  if (banners.length === 0) return null;

  return (
    <section
      className="offers-section"
      aria-roledescription="carousel"
      aria-label="Offers and coupon codes"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="offers-container">
        <div className="offers-heading">
          <div>
            <h2>Offers and coupon codes</h2>
            <p>Copy a code and apply it at checkout.</p>
          </div>

          {banners.length > 1 && (
            <div className="offers-arrows">
              <button type="button" onClick={() => goTo(active - 1)} aria-label="Previous offer">‹</button>
              <button type="button" onClick={() => goTo(active + 1)} aria-label="Next offer">›</button>
            </div>
          )}
        </div>

        <div className="offers-track" ref={trackRef} onScroll={onScroll}>
          {banners.map((banner, index) => (
            <article
              key={banner.id}
              className="offer-slide"
              aria-roledescription="slide"
              aria-label={`${index + 1} of ${banners.length}`}
            >
              <div className="offer-content">
                {banner.coupon && (banner.title || banner.subtitle) && (
                  <span className="offer-kicker">
                    {[banner.title, banner.subtitle].filter(Boolean).join(" ")}
                  </span>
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
                {banner.coupon && (
                  <span className="offer-ribbon">
                    {banner.coupon.code} · checkout discount
                  </span>
                )}
                <img
                  className="offer-image"
                  src={banner.imageUrl}
                  alt={banner.title || "Special offer"}
                  loading={index === 0 ? "eager" : "lazy"}
                  decoding="async"
                />
              </div>
            </article>
          ))}
        </div>

        {banners.length > 1 && (
          <div className="offers-dots" role="tablist" aria-label="Choose an offer">
            {banners.map((banner, index) => (
              <button
                key={banner.id}
                type="button"
                role="tab"
                aria-selected={index === active}
                aria-label={`Offer ${index + 1}`}
                className={index === active ? "active" : ""}
                onClick={() => goTo(index)}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

export default OffersCarousel;
