import { useEffect, useMemo, useState } from "react";
import { ImagePlus, Loader2, Star, Video, X } from "lucide-react";

import { getApiErrorMessage } from "../../services/api";
import { REVIEW_MEDIA_LIMITS, submitProductReview } from "../../services/productService";

import "./ReviewForm.css";

// ==========================================
// WRITE OR EDIT A PRODUCT REVIEW
// Stars, an optional title, a message, up to 4 photos and 1 video.
// Used on the product page and from My Orders. The review is published
// once the seller approves it.
// ==========================================

const extensionOf = (name) => name.slice(name.lastIndexOf(".")).toLowerCase();
const megabytes = (bytes) => `${Math.round(bytes / (1024 * 1024))} MB`;

export default function ReviewForm({ productId, productName, existing, onSaved, onCancel }) {
  const [rating, setRating] = useState(existing?.rating || 0);
  const [title, setTitle] = useState(existing?.title || "");
  const [text, setText] = useState(existing?.review || "");
  const [kept, setKept] = useState(existing?.media || []);
  const [images, setImages] = useState([]);
  const [video, setVideo] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);

  const keptImages = kept.filter((item) => item.type === "image");
  const keptVideo = kept.find((item) => item.type === "video");
  const photoSlots = REVIEW_MEDIA_LIMITS.maxImages - keptImages.length - images.length;

  // Local previews for files that are not uploaded yet.
  const previews = useMemo(
    () => ({
      images: images.map((file) => URL.createObjectURL(file)),
      video: video ? URL.createObjectURL(video) : null,
    }),
    [images, video]
  );

  useEffect(
    () => () => {
      previews.images.forEach((url) => URL.revokeObjectURL(url));
      if (previews.video) URL.revokeObjectURL(previews.video);
    },
    [previews]
  );

  const addPhotos = (event) => {
    const chosen = Array.from(event.target.files || []);
    event.target.value = "";
    setError("");

    const bad = chosen.find((file) => !REVIEW_MEDIA_LIMITS.imageTypes.includes(extensionOf(file.name)));
    if (bad) return setError("Photos must be JPG, PNG or WebP files.");

    const big = chosen.find((file) => file.size > REVIEW_MEDIA_LIMITS.imageBytes);
    if (big) return setError(`Each photo must be ${megabytes(REVIEW_MEDIA_LIMITS.imageBytes)} or smaller.`);

    if (chosen.length > photoSlots) {
      setError(`You can add up to ${REVIEW_MEDIA_LIMITS.maxImages} photos.`);
    }

    setImages((current) => [...current, ...chosen.slice(0, Math.max(photoSlots, 0))]);
    return undefined;
  };

  const chooseVideo = (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    setError("");
    if (!file) return;

    if (!REVIEW_MEDIA_LIMITS.videoTypes.includes(extensionOf(file.name))) {
      setError("Videos must be MP4, WebM or MOV files.");
      return;
    }

    if (file.size > REVIEW_MEDIA_LIMITS.videoBytes) {
      setError(`The video must be ${megabytes(REVIEW_MEDIA_LIMITS.videoBytes)} or smaller.`);
      return;
    }

    setVideo(file);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (rating < 1) return setError("Please choose a star rating.");
    if (text.trim().length < 10) return setError("Please write at least 10 characters about the product.");

    const mediaChanged = kept.length !== (existing?.media || []).length;

    setBusy(true);
    setError("");
    setProgress(0);

    try {
      const saved = await submitProductReview(
        productId,
        {
          rating,
          title,
          review: text,
          images,
          video,
          keepMedia: mediaChanged || images.length || video ? kept.map((item) => item.path) : undefined,
        },
        setProgress
      );
      onSaved?.(saved);
    } catch (submitError) {
      setError(getApiErrorMessage(submitError, "Unable to save your review."));
    } finally {
      setBusy(false);
    }
    return undefined;
  };

  return (
    <form className="review-form" onSubmit={handleSubmit} noValidate>
      {productName && <p className="review-form-product">Reviewing <strong>{productName}</strong></p>}

      <fieldset className="review-rating-input">
        <legend>Your rating *</legend>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            className={n <= rating ? "filled" : ""}
            onClick={() => setRating(n)}
            aria-label={`${n} star${n > 1 ? "s" : ""}`}
            aria-pressed={rating === n}
          >
            <Star size={26} aria-hidden="true" />
          </button>
        ))}
      </fieldset>

      <label htmlFor={`review-title-${productId}`}>Title (optional)</label>
      <input
        id={`review-title-${productId}`}
        maxLength={150}
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        placeholder="Sum it up in a few words"
      />

      <label htmlFor={`review-text-${productId}`}>Your review *</label>
      <textarea
        id={`review-text-${productId}`}
        rows={4}
        maxLength={2000}
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder="How was the print quality, fit and finish?"
      />

      <div className="review-media-picker">
        <span className="review-media-label">Photos and video (optional)</span>

        <div className="review-media-grid">
          {keptImages.map((item) => (
            <div className="review-media-thumb" key={item.path}>
              <img src={item.url} alt="Your review photo" />
              <button type="button" onClick={() => setKept((list) => list.filter((m) => m.path !== item.path))} aria-label="Remove photo">
                <X size={14} />
              </button>
            </div>
          ))}

          {previews.images.map((url, index) => (
            <div className="review-media-thumb" key={url}>
              <img src={url} alt={`New photo ${index + 1}`} />
              <button type="button" onClick={() => setImages((list) => list.filter((_, i) => i !== index))} aria-label="Remove photo">
                <X size={14} />
              </button>
            </div>
          ))}

          {keptVideo && !video && (
            <div className="review-media-thumb video" key={keptVideo.path}>
              <video src={keptVideo.url} muted preload="metadata" />
              <button type="button" onClick={() => setKept((list) => list.filter((m) => m.path !== keptVideo.path))} aria-label="Remove video">
                <X size={14} />
              </button>
            </div>
          )}

          {previews.video && (
            <div className="review-media-thumb video">
              <video src={previews.video} muted preload="metadata" />
              <button type="button" onClick={() => setVideo(null)} aria-label="Remove video">
                <X size={14} />
              </button>
            </div>
          )}

          {photoSlots > 0 && (
            <label className="review-media-add">
              <ImagePlus size={20} />
              <span>Add photos</span>
              <input type="file" accept=".jpg,.jpeg,.png,.webp" multiple onChange={addPhotos} hidden />
            </label>
          )}

          {!video && !keptVideo && (
            <label className="review-media-add">
              <Video size={20} />
              <span>Add video</span>
              <input type="file" accept=".mp4,.webm,.mov,video/*" onChange={chooseVideo} hidden />
            </label>
          )}
        </div>

        <small>Up to 4 photos (5 MB each) and 1 video (25 MB).</small>
      </div>

      {error && <p className="review-message error" role="alert">{error}</p>}

      <div className="review-form-actions">
        <button type="submit" className="review-write-button" disabled={busy}>
          {busy && <Loader2 size={16} className="review-spin" />}
          {busy && (images.length || video) ? `Uploading ${progress}%` : existing ? "Update review" : "Submit review"}
        </button>
        {onCancel && (
          <button type="button" className="review-cancel-button" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
