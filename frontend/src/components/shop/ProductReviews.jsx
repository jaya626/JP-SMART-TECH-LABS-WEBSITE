import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { BadgeCheck, Loader2, RefreshCw, Star } from "lucide-react";

import useAuthSession from "../../hooks/useAuthSession";
import { getApiErrorMessage } from "../../services/api";
import { getMyProductReview, getProductReviews } from "../../services/productService";
import ReviewForm from "./ReviewForm";

// ==========================================
// PRODUCT REVIEWS (product details "Reviews" tab)
// Approved reviews with a rating summary, photos and videos. A customer
// who has received the product can write or edit their own review; it is
// published once the seller approves it.
// ==========================================

const PAGE_SIZE = 10;

const formatDate = (value) =>
  new Date(value).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });

function Stars({ value, size = 16 }) {
  return (
    <span className="review-stars" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} size={size} className={n <= Math.round(value) ? "filled" : ""} aria-hidden="true" />
      ))}
    </span>
  );
}

function ReviewMedia({ media = [] }) {
  if (!media.length) return null;

  return (
    <div className="review-media-gallery">
      {media.map((item) =>
        item.type === "video" ? (
          <video key={item.path} src={item.url} controls preload="metadata" />
        ) : (
          <a key={item.path} href={item.url} target="_blank" rel="noreferrer" aria-label="Open photo">
            <img src={item.url} alt="Customer photo" loading="lazy" />
          </a>
        )
      )}
    </div>
  );
}

export default function ProductReviews({ productId, openForm = false }) {
  const session = useAuthSession();
  const location = useLocation();
  const sectionRef = useRef(null);
  const isCustomer = session?.profile?.role === "customer";

  const [data, setData] = useState({ summary: null, reviews: [] });
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const [mine, setMine] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [formMessage, setFormMessage] = useState("");

  const load = useCallback(async () => {
    setIsLoading(true);
    setLoadError("");

    try {
      const result = await getProductReviews(productId, { limit: PAGE_SIZE });
      setData({ summary: result?.summary || null, reviews: result?.reviews || [] });
      setHasMore((result?.reviews || []).length === PAGE_SIZE);
    } catch (error) {
      setLoadError(getApiErrorMessage(error, "Unable to load reviews."));
    } finally {
      setIsLoading(false);
    }
  }, [productId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!isCustomer) {
      setMine(null);
      return undefined;
    }

    let active = true;

    getMyProductReview(productId)
      .then((result) => {
        if (!active) return;
        setMine(result);
        if (openForm && (result?.can_review || result?.review)) {
          setShowForm(true);
          sectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      })
      .catch(() => active && setMine(null));

    return () => {
      active = false;
    };
  }, [isCustomer, productId, openForm]);

  const loadMore = async () => {
    setLoadingMore(true);

    try {
      const result = await getProductReviews(productId, {
        limit: PAGE_SIZE,
        offset: data.reviews.length,
      });
      const more = result?.reviews || [];
      setData((current) => ({ ...current, reviews: [...current.reviews, ...more] }));
      setHasMore(more.length === PAGE_SIZE);
    } catch (error) {
      setLoadError(getApiErrorMessage(error, "Unable to load more reviews."));
    } finally {
      setLoadingMore(false);
    }
  };

  const handleSaved = (saved) => {
    setMine((current) => ({ ...current, review: saved }));
    setShowForm(false);
    setFormMessage("Thank you! Your review will appear here once it has been approved.");
  };

  const summary = data.summary;
  const count = Number(summary?.count || 0);

  const renderWriteArea = () => {
    if (!session) {
      return (
        <p className="review-hint">
          <Link to="/login" state={{ from: location }}>Log in</Link> to review a product you have bought.
        </p>
      );
    }

    if (!isCustomer || !mine) return null;

    if (!mine.can_review && !mine.review) {
      return <p className="review-hint">You can review this product once your order has been delivered.</p>;
    }

    if (showForm) {
      return (
        <ReviewForm
          productId={productId}
          existing={mine.review}
          onSaved={handleSaved}
          onCancel={() => setShowForm(false)}
        />
      );
    }

    return (
      <div className="review-mine">
        {mine.review && (
          <p>
            Your review ({mine.review.rating}★) is{" "}
            <strong>
              {mine.review.status === "approved"
                ? "published"
                : mine.review.status === "rejected"
                  ? "not approved"
                  : "waiting for approval"}
            </strong>
            .
          </p>
        )}
        <button type="button" className="review-write-button" onClick={() => setShowForm(true)}>
          {mine.review ? "Edit your review" : "Write a review"}
        </button>
      </div>
    );
  };

  return (
    <div className="product-reviews" ref={sectionRef}>
      <h3>Customer Reviews</h3>

      {isLoading ? (
        <div className="no-reviews">
          <Loader2 size={24} className="review-spin" />
          <p>Loading reviews...</p>
        </div>
      ) : loadError && data.reviews.length === 0 ? (
        <div className="no-reviews">
          <p>{loadError}</p>
          <button type="button" className="review-cancel-button" onClick={load}>
            <RefreshCw size={15} /> Try again
          </button>
        </div>
      ) : (
        <>
          {count > 0 ? (
            <div className="review-summary">
              <div className="review-average">
                <strong>{Number(summary.average).toFixed(1)}</strong>
                <Stars value={Number(summary.average)} />
                <span>{count} review{count === 1 ? "" : "s"}</span>
              </div>
              <ul className="review-distribution">
                {[5, 4, 3, 2, 1].map((n) => {
                  const rows = Number(summary.distribution?.[n] || 0);
                  return (
                    <li key={n}>
                      <span>{n}★</span>
                      <span className="review-bar">
                        <span style={{ width: `${count ? (rows / count) * 100 : 0}%` }} />
                      </span>
                      <span>{rows}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : (
            <div className="no-reviews">
              <span aria-hidden="true">☆</span>
              <h4>No Reviews Yet</h4>
              <p>Be the first to share your experience with this product.</p>
            </div>
          )}

          {formMessage && (
            <p className="review-message success" role="status">
              {formMessage}
            </p>
          )}

          {renderWriteArea()}

          {data.reviews.length > 0 && (
            <ul className="review-list">
              {data.reviews.map((review) => (
                <li key={review.id} className="review-item">
                  <div className="review-item-top">
                    <Stars value={review.rating} size={14} />
                    {review.title && <strong>{review.title}</strong>}
                  </div>
                  <p>{review.review}</p>
                  <ReviewMedia media={review.media} />
                  <span className="review-meta">
                    {review.reviewer} · {formatDate(review.created_at)}
                    {review.verified && (
                      <span className="review-verified">
                        <BadgeCheck size={14} /> Verified purchase
                      </span>
                    )}
                  </span>
                  {review.seller_response && (
                    <p className="review-response">
                      <strong>JP SMART TECH LABS:</strong> {review.seller_response}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}

          {hasMore && (
            <button type="button" className="review-cancel-button" onClick={loadMore} disabled={loadingMore}>
              {loadingMore ? "Loading..." : "Show more reviews"}
            </button>
          )}
        </>
      )}
    </div>
  );
}
