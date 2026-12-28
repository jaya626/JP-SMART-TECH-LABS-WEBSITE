
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Star,
  Search,
  Filter,
  MessageCircle,
  MessageSquare,
  Eye,
  X,
  Send,
  CheckCircle,
  Clock,
  Flag,
  Download,
  Package,
  ChevronDown,
  Edit3,
  MoreVertical,
  XCircle,
  Award,
} from "lucide-react";

import "../../styles/seller/seller-reviews.css";
import { getSellerReviews, updateSellerReview } from "../../services/sellerService";
import { getApiErrorMessage } from "../../services/api";
import { downloadCsv, formatDate as formatDateTime } from "../../utils/sellerFormat";
import { SellerError, SellerLoading } from "../../components/seller/SellerState";

const STATUS_LABELS = { pending: "Pending", approved: "Published", rejected: "Rejected" };
const STATUS_VALUES = { Pending: "pending", Published: "approved", Rejected: "rejected" };

const toViewReview = (review) => ({
  id: review.id,
  ref: `REV-${review.id.slice(0, 8).toUpperCase()}`,
  customer: review.customer?.name || "Customer",
  email: review.customer?.email || "",
  product: review.products?.name || "Deleted product",
  productId: review.products?.sku || "",
  rating: review.rating,
  date: review.created_at,
  title: review.title || "",
  comment: review.review || "",
  status: STATUS_LABELS[review.status] || "Pending",
  reply: review.seller_response || "",
  repliedAt: review.seller_responded_at,
  verified: Boolean(review.is_verified_purchase),
  media: Array.isArray(review.media) ? review.media : [],
});

// Customer photos and videos attached to a review.
const ReviewMediaStrip = ({ media, large = false }) =>
  media.length > 0 ? (
    <div className={`seller-review-media${large ? " large" : ""}`}>
      {media.map((item) =>
        item.type === "video" ? (
          <video key={item.path} src={item.url} controls={large} muted={!large} preload="metadata" />
        ) : (
          <a key={item.path} href={item.url} target="_blank" rel="noreferrer" aria-label="Open photo">
            <img src={item.url} alt="Customer review" loading="lazy" />
          </a>
        )
      )}
    </div>
  ) : null;

const formatDate = (date) => formatDateTime(date);

function RatingStars({ rating, size = 15 }) {
  return (
    <div className="review-stars" role="img" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          size={size}
          fill={star <= rating ? "#FFB000" : "none"}
          color={star <= rating ? "#FFB000" : "#94A3B8"}
          strokeWidth={1.8}
        />
      ))}
    </div>
  );
}

function SellerReviews() {
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [ratingFilter, setRatingFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [sortOrder, setSortOrder] = useState("newest");
  const [selectedReview, setSelectedReview] = useState(null);
  const [replyText, setReplyText] = useState("");
  const [editingReply, setEditingReply] = useState(false);
  const [notice, setNotice] = useState("");
  const [openMenu, setOpenMenu] = useState(null);
  const [rejectReview, setRejectReview] = useState(null);
  const [saving, setSaving] = useState(false);

  const loadPage = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const list = await getSellerReviews();
      setReviews((list || []).map(toViewReview));
    } catch (error) {
      setLoadError(getApiErrorMessage(error, "Unable to load reviews."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPage();
  }, [loadPage]);

  const totalReviews = reviews.length;

  const averageRating =
    totalReviews > 0
      ? reviews.reduce((sum, review) => sum + review.rating, 0) /
        totalReviews
      : 0;

  const publishedReviews = reviews.filter(
    (review) => review.status === "Published"
  );

  const pendingReviews = reviews.filter(
    (review) => review.status === "Pending"
  );

  const repliedReviews = reviews.filter(
    (review) => review.reply.trim() !== ""
  );

  const ratingDistribution = [5, 4, 3, 2, 1].map((rating) => {
    const count = reviews.filter(
      (review) => review.rating === rating
    ).length;

    return {
      rating,
      count,
      percentage:
        totalReviews > 0 ? (count / totalReviews) * 100 : 0,
    };
  });

  const filteredReviews = useMemo(() => {
    let result = reviews.filter((review) => {
      const search = searchTerm.toLowerCase();

      const matchesSearch =
        review.ref.toLowerCase().includes(search) ||
        review.customer.toLowerCase().includes(search) ||
        review.product.toLowerCase().includes(search) ||
        review.title.toLowerCase().includes(search) ||
        review.comment.toLowerCase().includes(search);

      const matchesRating =
        ratingFilter === "All" ||
        review.rating === Number(ratingFilter);

      const matchesStatus =
        statusFilter === "All" || review.status === statusFilter;

      return matchesSearch && matchesRating && matchesStatus;
    });

    result = [...result].sort((a, b) => {
      if (sortOrder === "newest") {
        return b.date.localeCompare(a.date);
      }

      if (sortOrder === "oldest") {
        return a.date.localeCompare(b.date);
      }

      if (sortOrder === "highest") {
        return b.rating - a.rating;
      }

      return a.rating - b.rating;
    });

    return result;
  }, [reviews, searchTerm, ratingFilter, statusFilter, sortOrder]);

  const showNotice = (message) => {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 3500);
  };

  // Applies the saved fields to the list and the open review.
  const applySaved = (saved) => {
    const changes = {
      status: STATUS_LABELS[saved.status] || "Pending",
      reply: saved.seller_response || "",
      repliedAt: saved.seller_responded_at,
    };
    setReviews((previous) =>
      previous.map((review) => (review.id === saved.id ? { ...review, ...changes } : review))
    );
    setSelectedReview((previous) =>
      previous?.id === saved.id ? { ...previous, ...changes } : previous
    );
  };

  const openReviewDetails = (review) => {
    setSelectedReview(review);
    setReplyText(review.reply || "");
    setEditingReply(false);
    setOpenMenu(null);
  };

  const saveReply = async () => {
    if (!replyText.trim()) {
      showNotice("Please enter a reply before submitting.");
      return;
    }

    setSaving(true);
    try {
      applySaved(await updateSellerReview(selectedReview.id, { sellerResponse: replyText.trim() }));
      setEditingReply(false);
      showNotice("Your response has been saved. It is shown under the review on the product page.");
    } catch (error) {
      showNotice(getApiErrorMessage(error, "Unable to save the response."));
    } finally {
      setSaving(false);
    }
  };

  const updateReviewStatus = async (id, status) => {
    setOpenMenu(null);
    setSaving(true);
    try {
      applySaved(await updateSellerReview(id, { status: STATUS_VALUES[status] }));
      showNotice(
        status === "Published"
          ? "Review published. It is now visible on the product page."
          : status === "Rejected"
          ? "Review rejected. It is hidden from the shop."
          : "Review moved back to pending."
      );
    } catch (error) {
      showNotice(getApiErrorMessage(error, "Unable to update the review."));
    } finally {
      setSaving(false);
    }
  };

  const confirmReject = async () => {
    const id = rejectReview.id;
    setRejectReview(null);
    await updateReviewStatus(id, "Rejected");
  };

  const exportReviews = () => {
    if (!reviews.length) {
      showNotice("There are no reviews to export yet.");
      return;
    }

    downloadCsv(
      "jp-smart-tech-customer-reviews.csv",
      reviews.map((review) => ({
        "Review ID": review.ref,
        Customer: review.customer,
        Email: review.email,
        Product: review.product,
        "Product ID": review.productId,
        Rating: review.rating,
        Date: formatDate(review.date),
        Title: review.title,
        Comment: review.comment,
        Status: review.status,
        "Verified Purchase": review.verified ? "Yes" : "No",
        "Seller Reply": review.reply,
      }))
    );
    showNotice("Review report downloaded.");
  };

  if (loading) {
    return (
      <div className="seller-reviews-page">
        <SellerLoading label="Loading reviews..." />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="seller-reviews-page">
        <SellerError message={loadError} onRetry={loadPage} />
      </div>
    );
  }

  return (
    <div className="seller-reviews-page">
      {/* PAGE HEADER */}
      <div className="reviews-page-header">
        <div>
          <span className="reviews-eyebrow">CUSTOMER EXPERIENCE</span>
          <h1>Customer Reviews</h1>
          <p>
            Monitor customer feedback, ratings and product experiences.
          </p>
        </div>

        <button
          type="button"
          className="reviews-export-btn"
          onClick={exportReviews}
        >
          <Download size={16} />
          Export Reviews
        </button>
      </div>

      {/* DEMO NOTICE */}
      <div className="reviews-demo-notice">
        <MessageSquare size={17} />
        <span>
          New reviews stay pending until you publish them. Only published
          reviews (and your responses) appear on product pages.
        </span>
      </div>

      {/* OVERVIEW */}
      <section className="reviews-stats-grid">
        <div className="reviews-stat-card">
          <div className="reviews-stat-top">
            <span>Average Rating</span>
            <div className="reviews-stat-icon orange">
              <Star size={19} />
            </div>
          </div>

          <div className="reviews-average">
            <h2>{averageRating.toFixed(1)}</h2>
            <RatingStars rating={Math.round(averageRating)} size={13} />
          </div>

          <p>Based on {totalReviews} {totalReviews === 1 ? "review" : "reviews"}</p>
        </div>

        <div className="reviews-stat-card">
          <div className="reviews-stat-top">
            <span>Total Reviews</span>
            <div className="reviews-stat-icon purple">
              <MessageCircle size={19} />
            </div>
          </div>

          <h2>{totalReviews}</h2>
          <p>Customer feedback received</p>
        </div>

        <div className="reviews-stat-card">
          <div className="reviews-stat-top">
            <span>Published Reviews</span>
            <div className="reviews-stat-icon green">
              <CheckCircle size={19} />
            </div>
          </div>

          <h2>{publishedReviews.length}</h2>
          <p>Visible customer feedback</p>
        </div>

        <div className="reviews-stat-card">
          <div className="reviews-stat-top">
            <span>Pending Reviews</span>
            <div className="reviews-stat-icon blue">
              <Clock size={19} />
            </div>
          </div>

          <h2>{pendingReviews.length}</h2>
          <p>Awaiting moderation</p>
        </div>
      </section>

      {/* ANALYTICS */}
      <section className="reviews-analytics-grid">
        <div className="reviews-analytics-card rating-distribution-card">
          <div className="reviews-card-heading">
            <div>
              <h3>Rating Distribution</h3>
              <p>Breakdown of customer star ratings.</p>
            </div>
            <Award size={20} />
          </div>

          <div className="rating-distribution">
            {ratingDistribution.map((item) => (
              <div className="rating-bar-row" key={item.rating}>
                <span className="rating-bar-label">
                  {item.rating} <Star size={11} fill="#FFB000" color="#FFB000" />
                </span>

                <div className="rating-bar-track">
                  <div
                    className="rating-bar-fill"
                    style={{ width: `${item.percentage}%` }}
                  />
                </div>

                <span className="rating-bar-count">{item.count}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="reviews-analytics-card response-card">
          <div className="reviews-card-heading">
            <div>
              <h3>Seller Responses</h3>
              <p>How many reviews have received a reply.</p>
            </div>
            <MessageSquare size={20} />
          </div>

          <div className="response-summary">
            <div className="response-circle">
              <div>
                <strong>
                  {totalReviews > 0
                    ? Math.round((repliedReviews.length / totalReviews) * 100)
                    : 0}
                  %
                </strong>
                <span>Responded</span>
              </div>
            </div>

            <div className="response-details">
              <div>
                <span className="response-dot replied" />
                <span>Replied</span>
                <strong>{repliedReviews.length}</strong>
              </div>
              <div>
                <span className="response-dot waiting" />
                <span>Awaiting reply</span>
                <strong>{totalReviews - repliedReviews.length}</strong>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* REVIEW MANAGEMENT */}
      <section className="reviews-management-card">
        <div className="reviews-management-header">
          <div>
            <h3>All Customer Reviews</h3>
            <p>Manage, respond to and monitor customer feedback.</p>
          </div>

          <span className="reviews-total-badge">
            {filteredReviews.length} Reviews
          </span>
        </div>

        {/* TOOLBAR */}
        <div className="reviews-toolbar">
          <div className="reviews-search">
            <Search size={16} />
            <input
              type="text"
              placeholder="Search customer, product or review..."
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
            />
          </div>

          <div className="reviews-filter-control">
            <Filter size={14} />
            <select
              aria-label="Filter by rating"
              value={ratingFilter}
              onChange={(event) => setRatingFilter(event.target.value)}
            >
              <option value="All">All Ratings</option>
              <option value="5">5 Stars</option>
              <option value="4">4 Stars</option>
              <option value="3">3 Stars</option>
              <option value="2">2 Stars</option>
              <option value="1">1 Star</option>
            </select>
          </div>

          <div className="reviews-filter-control">
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option value="All">All Status</option>
              <option value="Published">Published</option>
              <option value="Pending">Pending</option>
              <option value="Rejected">Rejected</option>
            </select>
            <ChevronDown size={13} />
          </div>

          <div className="reviews-filter-control sort-control">
            <select
              aria-label="Sort reviews"
              value={sortOrder}
              onChange={(event) => setSortOrder(event.target.value)}
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="highest">Highest Rating</option>
              <option value="lowest">Lowest Rating</option>
            </select>
          </div>
        </div>

        {/* REVIEW LIST */}
        <div className="reviews-list">
          {filteredReviews.map((review) => (
            <article className="review-item" key={review.id}>
              <div className="review-customer-avatar">
                {review.customer
                  .split(" ")
                  .map((part) => part[0])
                  .join("")
                  .slice(0, 2)
                  .toUpperCase()}
              </div>

              <div className="review-item-content">
                <div className="review-item-top">
                  <div className="review-customer-info">
                    <h4>{review.customer}</h4>
                    <span>{review.email}</span>
                  </div>

                  <div className="review-item-actions">
                    <span className="review-date">
                      {formatDate(review.date)}
                    </span>

                    <div className="review-menu-container">
                      <button
                        type="button"
                        className="review-menu-btn"
                        onClick={() =>
                          setOpenMenu(
                            openMenu === review.id ? null : review.id
                          )
                        }
                        aria-label="Review actions"
                      >
                        <MoreVertical size={17} />
                      </button>

                      {openMenu === review.id && (
                        <div className="review-dropdown">
                          {review.status !== "Rejected" && (
                            <button
                              type="button"
                              onClick={() => {
                                setRejectReview(review);
                                setOpenMenu(null);
                              }}
                            >
                              <Flag size={14} />
                              Reject Review
                            </button>
                          )}

                          {review.status !== "Published" && (
                            <button
                              type="button"
                              onClick={() =>
                                updateReviewStatus(review.id, "Published")
                              }
                            >
                              <CheckCircle size={14} />
                              Publish Review
                            </button>
                          )}

                          {review.status === "Published" && (
                            <button
                              type="button"
                              onClick={() =>
                                updateReviewStatus(review.id, "Pending")
                              }
                            >
                              <Clock size={14} />
                              Mark as Pending
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="review-rating-line">
                  <RatingStars rating={review.rating} size={13} />

                  <span
                    className={`review-status-badge ${review.status.toLowerCase()}`}
                  >
                    {review.status === "Published" ? (
                      <CheckCircle size={11} />
                    ) : review.status === "Rejected" ? (
                      <XCircle size={11} />
                    ) : (
                      <Clock size={11} />
                    )}
                    {review.status}
                  </span>

                  {review.verified && (
                    <span className="review-verified">
                      <CheckCircle size={11} />
                      Verified Purchase
                    </span>
                  )}

                </div>

                <div className="review-product">
                  <Package size={13} />
                  <span>{review.product}</span>
                  <small>{review.productId}</small>
                </div>

                <h5>{review.title}</h5>
                <p className="review-comment">{review.comment}</p>
                <ReviewMediaStrip media={review.media} />

                <div className="review-item-footer">
                  <span className="review-helpful">
                    <MessageCircle size={13} />
                    {review.reply ? "You responded" : "No response yet"}
                  </span>

                  <div className="review-footer-actions">
                    <button
                      type="button"
                      onClick={() => openReviewDetails(review)}
                    >
                      <Eye size={14} />
                      View Details
                    </button>

                    <button
                      type="button"
                      onClick={() => openReviewDetails(review)}
                    >
                      <MessageCircle size={14} />
                      {review.reply ? "Edit Reply" : "Reply"}
                    </button>
                  </div>
                </div>

                {review.reply && (
                  <div className="review-seller-reply">
                    <div className="seller-reply-heading">
                      <MessageSquare size={13} />
                      <strong>Seller Response</strong>
                    </div>
                    <p>{review.reply}</p>
                  </div>
                )}
              </div>
            </article>
          ))}

          {filteredReviews.length === 0 && (
            <div className="reviews-empty-state">
              <MessageCircle size={30} />
              <h4>No reviews found</h4>
              <p>Try changing your search or filter settings.</p>
            </div>
          )}
        </div>
      </section>

      {/* REVIEW DETAILS MODAL */}
      {selectedReview && (
        <div
          className="reviews-modal-overlay"
          onClick={() => setSelectedReview(null)}
        >
          <div
            className="reviews-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="reviews-modal-header">
              <div>
                <span>REVIEW DETAILS</span>
                <h3>{selectedReview.id}</h3>
              </div>

              <button
                type="button"
                onClick={() => setSelectedReview(null)}
              >
                <X size={19} />
              </button>
            </div>

            <div className="reviews-modal-customer">
              <div className="review-customer-avatar large">
                {selectedReview.customer
                  .split(" ")
                  .map((part) => part[0])
                  .join("")
                  .slice(0, 2)
                  .toUpperCase()}
              </div>

              <div>
                <strong>{selectedReview.customer}</strong>
                <p>{selectedReview.email}</p>
              </div>
            </div>

            <div className="reviews-modal-details">
              <div>
                <span>Product</span>
                <strong>{selectedReview.product}</strong>
              </div>
              <div>
                <span>Review Date</span>
                <strong>{formatDate(selectedReview.date)}</strong>
              </div>
              <div>
                <span>Rating</span>
                <RatingStars rating={selectedReview.rating} />
              </div>
              <div>
                <span>Status</span>
                <strong>{selectedReview.status}</strong>
              </div>
            </div>

            <div className="reviews-modal-comment">
              <strong>{selectedReview.title}</strong>
              <p>{selectedReview.comment}</p>
              <ReviewMediaStrip media={selectedReview.media} large />
            </div>

            <div className="reviews-reply-section">
              <label htmlFor="seller-review-reply">
                {selectedReview.reply && !editingReply
                  ? "Your Response"
                  : "Write a Response"}
              </label>

              {selectedReview.reply && !editingReply ? (
                <div className="reviews-existing-reply">
                  <p>{selectedReview.reply}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingReply(true);
                      setReplyText(selectedReview.reply);
                    }}
                  >
                    <Edit3 size={13} />
                    Edit Reply
                  </button>
                </div>
              ) : (
                <>
                  <textarea
                    id="seller-review-reply"
                    rows={4}
                    value={replyText}
                    onChange={(event) => setReplyText(event.target.value)}
                    placeholder="Write a professional response to your customer..."
                  />

                  <div className="reviews-reply-actions">
                    <button
                      type="button"
                      className="reviews-cancel-btn"
                      onClick={() => {
                        if (selectedReview.reply) {
                          setEditingReply(false);
                          setReplyText(selectedReview.reply);
                        } else {
                          setSelectedReview(null);
                        }
                      }}
                    >
                      Cancel
                    </button>

                    <button
                      type="button"
                      className="reviews-submit-reply"
                      onClick={saveReply}
                      disabled={saving}
                    >
                      <Send size={14} />
                      {saving ? "Saving..." : "Save Response"}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* REJECT REVIEW MODAL */}
      {rejectReview && (
        <div
          className="reviews-modal-overlay"
          onClick={() => setRejectReview(null)}
        >
          <div
            className="reviews-report-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="reviews-modal-header">
              <div>
                <span>REVIEW MODERATION</span>
                <h3>Reject Review</h3>
              </div>

              <button
                type="button"
                onClick={() => setRejectReview(null)}
              >
                <X size={19} />
              </button>
            </div>

            <p className="reviews-report-description">
              Reject review {rejectReview.ref} by {rejectReview.customer}? It will
              be hidden from the shop. Use this for spam, abusive language or
              reviews that are not about the product. You can publish it again
              later.
            </p>

            <div className="reviews-reply-actions">
              <button
                type="button"
                className="reviews-cancel-btn"
                onClick={() => setRejectReview(null)}
              >
                Cancel
              </button>

              <button
                type="button"
                className="reviews-report-submit"
                onClick={confirmReject}
              >
                <Flag size={14} />
                Reject Review
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TOAST */}
      {notice && (
        <div className="reviews-toast">
          <CheckCircle size={16} />
          {notice}
        </div>
      )}
    </div>
  );
}

export default SellerReviews;
