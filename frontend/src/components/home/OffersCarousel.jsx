import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePromoBanners } from "../../queries/catalog";
import OfferSlide from "./OfferSlide";
import "./OffersCarousel.css";

const AUTOPLAY_MS = 5000;

// Offer and coupon slides managed by the seller (Seller > Coupons > Home page offers).
// Hidden when there are no active offers.
function OffersCarousel() {
  const { data } = usePromoBanners();
  const banners = useMemo(() => (data || []).filter((item) => item.imageUrl), [data]);
  const count = banners.length;
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState(true);
  // Waits while the visitor is on the coupon code or a link, so the slide
  // does not move away under them.
  const [held, setHeld] = useState(false);
  const trackRef = useRef(null);
  // The slide being scrolled to; scroll events on the way there are ignored.
  const targetRef = useRef(null);

  const goTo = useCallback((index) => {
    const track = trackRef.current;
    if (!track || count === 0) return;
    const next = (index + count) % count;
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    targetRef.current = next;
    track.scrollTo({ left: next * track.clientWidth, behavior: still ? "instant" : "smooth" });
    setActive(next);
  }, [count]);

  // Keep the dots in step when the visitor swipes.
  const onScroll = () => {
    const track = trackRef.current;
    if (!track) return;
    const position = track.scrollLeft / Math.max(track.clientWidth, 1);
    if (targetRef.current !== null) {
      if (Math.abs(position - targetRef.current) < 0.02) targetRef.current = null;
      return;
    }
    setActive(Math.round(position));
  };

  // Each slide stays for the full time, also after an arrow, dot or swipe.
  useEffect(() => {
    if (count < 2 || !playing || held) return undefined;
    const timer = window.setTimeout(() => goTo(active + 1), AUTOPLAY_MS);
    return () => window.clearTimeout(timer);
  }, [active, count, goTo, playing, held]);

  if (count === 0) return null;

  const onControl = (target) => Boolean(target.closest?.(".offer-actions, .offer-note a"));

  return (
    <section className="offers-section" aria-roledescription="carousel" aria-label="Offers and coupon codes">
      <div className="offers-container">
        <div className="offers-heading">
          <div>
            <h2>Offers and coupon codes</h2>
            <p>Copy a code and apply it at checkout.</p>
          </div>

          {count > 1 && (
            <div className="offers-arrows">
              <button type="button" onClick={() => goTo(active - 1)} aria-label="Previous offer">‹</button>
              <button type="button" onClick={() => goTo(active + 1)} aria-label="Next offer">›</button>
            </div>
          )}
        </div>

        <div
          className="offers-track"
          ref={trackRef}
          onScroll={onScroll}
          // A swipe takes over from a slide change in progress.
          onTouchStart={() => { targetRef.current = null; }}
          onWheel={() => { targetRef.current = null; }}
          onPointerOver={(event) => event.pointerType === "mouse" && setHeld(onControl(event.target))}
          onPointerLeave={() => setHeld(false)}
          onFocus={(event) => event.target.matches(":focus-visible") && setHeld(true)}
          onBlur={() => setHeld(false)}
        >
          {banners.map((banner, index) => (
            <OfferSlide
              key={banner.id}
              banner={banner}
              eager={index === 0}
              aria-roledescription="slide"
              aria-label={`${index + 1} of ${count}`}
            />
          ))}
        </div>

        {count > 1 && (
          <div className="offers-controls">
            <div className="offers-dots" role="group" aria-label="Choose an offer">
              {banners.map((banner, index) => (
                <button
                  key={banner.id}
                  type="button"
                  aria-current={index === active ? "true" : undefined}
                  aria-label={`Offer ${index + 1}`}
                  className={index === active ? "active" : ""}
                  onClick={() => goTo(index)}
                />
              ))}
            </div>
            <button
              type="button"
              className="offers-pause"
              onClick={() => setPlaying((current) => !current)}
              aria-label={playing ? "Pause offers" : "Play offers"}
              title={playing ? "Pause" : "Play"}
            >
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path d={playing ? "M4 3h3v10H4zM9 3h3v10H9z" : "M5 3l8 5-8 5z"} />
              </svg>
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

export default OffersCarousel;
