
import { useMemo, useState } from "react";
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
  Award,
  TrendingUp,
  ThumbsUp,
  Package,
  ChevronDown,
  Edit3,
  Trash2,
  MoreVertical,
} from "lucide-react";

import "../../styles/seller/seller-reviews.css";

const initialReviews = [
  {
    id: "REV-1001",
    customer: "Arun Kumar",
    email: "arun@example.com",
    product: "PLA White Filament",
    productId: "PRD-1001",
    rating: 5,
    date: "2026-11-29",
    title: "Excellent print quality!",
    comment:
      "The filament quality is excellent. I received consistent results with very smooth surface finishing. Packaging was also good.",
    status: "Published",
    reply:
      "Thank you for your valuable feedback! We're glad you liked the filament quality.",
    helpful: 12,
    featured: true,
    verified: true,
  },
  {
    id: "REV-1002",
    customer: "Priya Sharma",
    email: "priya@example.com",
    product: "PETG Black Filament",
    productId: "PRD-1002",
    rating: 4,
    date: "2026-11-28",
    title: "Good material for functional parts",
    comment:
      "The PETG filament works well for functional prints. Delivery was on time. The spool packaging could be improved slightly.",
    status: "Published",
    reply: "",
    helpful: 8,
    featured: false,
    verified: true,
  },
  {
    id: "REV-1003",
    customer: "Rahul S",
    email: "rahul@example.com",
    product: "TPU Flexible Filament",
    productId: "PRD-1003",
    rating: 5,
    date: "2026-11-27",
    title: "Great flexibility",
    comment:
      "Very flexible and durable material. Perfect for my prototype project. I will definitely order again.",
    status: "Published",
    reply:
      "Thank you! We appreciate your feedback and look forward to serving you again.",
    helpful: 15,
    featured: true,
    verified: true,
  },
  {
    id: "REV-1004",
    customer: "Divya R",
    email: "divya@example.com",
    product: "Custom 3D Printed Model",
    productId: "PRD-1004",
    rating: 3,
    date: "2026-11-26",
    title: "Good product, delivery took longer",
    comment:
      "The model quality was good, but delivery took a little longer than expected. The finishing was satisfactory.",
    status: "Published",
    reply: "",
    helpful: 3,
    featured: false,
    verified: true,
  },
  {
    id: "REV-1005",
    customer: "Karthik M",
    email: "karthik@example.com",
    product: "PVA Support Filament",
    productId: "PRD-1005",
    rating: 2,
    date: "2026-11-25",
    title: "Need better packaging",
    comment:
      "The material quality was acceptable, but the package arrived with some damage. Please improve the packaging.",
    status: "Pending",
    reply: "",
    helpful: 1,
    featured: false,
    verified: true,
  },
  {
    id: "REV-1006",
    customer: "Meena S",
    email: "meena@example.com",
    product: "PLA White Filament",
    productId: "PRD-1001",
    rating: 5,
    date: "2026-11-24",
    title: "Worth the price",
    comment:
      "Excellent value for money. The filament feeds smoothly and produces reliable prints. Highly recommended.",
    status: "Published",
    reply: "",
    helpful: 10,
    featured: false,
    verified: true,
  },
  {
    id: "REV-1007",
    customer: "Vijay R",
    email: "vijay@example.com",
    product: "PETG Black Filament",
    productId: "PRD-1002",
    rating: 1,
    date: "2026-11-23",
    title: "Not satisfied",
    comment:
      "I experienced printing issues with this material. I would appreciate some guidance on the recommended print settings.",
    status: "Pending",
    reply: "",
    helpful: 0,
    featured: false,
    verified: false,
  },
];

const formatDate = (date) =>
  new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

function RatingStars({ rating, size = 15 }) {
  return (
    <div className="review-stars" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          size={size}
          fill={star <= rating ? "#FFA239" : "none"}
          color={star <= rating ? "#FFA239" : "#DCD4E0"}
          strokeWidth={1.8}
        />
      ))}
    </div>
  );
}

function SellerReviews() {
  const [reviews, setReviews] = useState(initialReviews);
  const [searchTerm, setSearchTerm] = useState("");
  const [ratingFilter, setRatingFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [sortOrder, setSortOrder] = useState("newest");
  const [selectedReview, setSelectedReview] = useState(null);
  const [replyText, setReplyText] = useState("");
  const [editingReply, setEditingReply] = useState(false);
  const [notice, setNotice] = useState("");
  const [openMenu, setOpenMenu] = useState(null);
  const [reportReview, setReportReview] = useState(null);
  const [reportReason, setReportReason] = useState("");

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
        review.id.toLowerCase().includes(search) ||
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
    window.setTimeout(() => setNotice(""), 3000);
  };

  const openReviewDetails = (review) => {
    setSelectedReview(review);
    setReplyText(review.reply || "");
    setEditingReply(false);
    setOpenMenu(null);
  };

  const saveReply = () => {
    if (!replyText.trim()) {
      showNotice("Please enter a reply before submitting.");
      return;
    }

    setReviews((previous) =>
      previous.map((review) =>
        review.id === selectedReview.id
          ? { ...review, reply: replyText.trim() }
          : review
      )
    );

    setSelectedReview((previous) => ({
      ...previous,
      reply: replyText.trim(),
    }));

    setEditingReply(false);
    showNotice("Your demo reply has been saved.");
  };

  const toggleFeatured = (id) => {
    setReviews((previous) =>
      previous.map((review) =>
        review.id === id
          ? { ...review, featured: !review.featured }
          : review
      )
    );

    setOpenMenu(null);
    showNotice("Featured review setting updated.");
  };

  const updateReviewStatus = (id, status) => {
    setReviews((previous) =>
      previous.map((review) =>
        review.id === id ? { ...review, status } : review
      )
    );

    setOpenMenu(null);
    setSelectedReview(null);
    showNotice(`Review marked as ${status}.`);
  };

  const submitReport = () => {
    if (!reportReason) {
      showNotice("Please select a reason for reporting.");
      return;
    }

    setReportReview(null);
    setReportReason("");
    showNotice("Demo report recorded. Backend moderation is required.");
  };

  const exportReviews = () => {
    const headers = [
      "Review ID",
      "Customer",
      "Email",
      "Product",
      "Rating",
      "Date",
      "Title",
      "Comment",
      "Status",
      "Seller Reply",
      "Featured",
    ];

    const rows = reviews.map((review) => [
      review.id,
      review.customer,
      review.email,
      review.product,
      review.rating,
      review.date,
      review.title,
      review.comment,
      review.status,
      review.reply,
      review.featured ? "Yes" : "No",
    ]);

    const csv = [headers, ...rows]
      .map((row) =>
        row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(",")
      )
      .join("\n");

    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "jp-smart-tech-customer-reviews.csv";
    link.click();

    URL.revokeObjectURL(url);
    showNotice("Review report downloaded.");
  };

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
          <TrendingUp size={16} />
          Export Reviews
        </button>
      </div>

      {/* DEMO NOTICE */}
      <div className="reviews-demo-notice">
        <MessageSquare size={17} />
        <span>
          Sample review data for frontend demonstration. Verified customer
          reviews and moderation will be connected through the backend.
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

          <p>Based on {totalReviews} sample reviews</p>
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
                  {item.rating} <Star size={11} fill="#FFA239" color="#FFA239" />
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
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option value="All">All Status</option>
              <option value="Published">Published</option>
              <option value="Pending">Pending</option>
            </select>
            <ChevronDown size={13} />
          </div>

          <div className="reviews-filter-control sort-control">
            <select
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
                          <button
                            type="button"
                            onClick={() => toggleFeatured(review.id)}
                          >
                            <Award size={14} />
                            {review.featured
                              ? "Remove Featured"
                              : "Mark as Featured"}
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setReportReview(review);
                              setOpenMenu(null);
                            }}
                          >
                            <Flag size={14} />
                            Report Review
                          </button>

                          {review.status === "Pending" && (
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

                  {review.featured && (
                    <span className="review-featured">
                      <Award size={11} />
                      Featured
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

                <div className="review-item-footer">
                  <span className="review-helpful">
                    <ThumbsUp size={13} />
                    {review.helpful} found this helpful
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
                    >
                      <Send size={14} />
                      Save Response
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* REPORT REVIEW MODAL */}
      {reportReview && (
        <div
          className="reviews-modal-overlay"
          onClick={() => setReportReview(null)}
        >
          <div
            className="reviews-report-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="reviews-modal-header">
              <div>
                <span>REVIEW MODERATION</span>
                <h3>Report Review</h3>
              </div>

              <button
                type="button"
                onClick={() => setReportReview(null)}
              >
                <X size={19} />
              </button>
            </div>

            <p className="reviews-report-description">
              Select why you want to report review {reportReview.id}.
            </p>

            <div className="reviews-report-options">
              {[
                "Spam or fake review",
                "Abusive or inappropriate language",
                "Irrelevant content",
                "Conflict of interest",
                "Other",
              ].map((reason) => (
                <label key={reason}>
                  <input
                    type="radio"
                    name="report-reason"
                    value={reason}
                    checked={reportReason === reason}
                    onChange={(event) => setReportReason(event.target.value)}
                  />
                  <span>{reason}</span>
                </label>
              ))}
            </div>

            <div className="reviews-reply-actions">
              <button
                type="button"
                className="reviews-cancel-btn"
                onClick={() => setReportReview(null)}
              >
                Cancel
              </button>

              <button
                type="button"
                className="reviews-report-submit"
                onClick={submitReport}
              >
                <Flag size={14} />
                Submit Report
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
