import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

// Full-size view of one gallery photo. Arrow keys move between photos,
// Escape closes. index is null when closed.
export default function GalleryLightbox({ items = [], index, onClose, onChange }) {
  const closeRef = useRef(null);
  const isOpen = index !== null && index !== undefined && items[index];
  const count = items.length;

  useEffect(() => {
    if (!isOpen) return undefined;

    const onKey = (event) => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowRight") onChange((index + 1) % count);
      if (event.key === "ArrowLeft") onChange((index - 1 + count) % count);
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    closeRef.current?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [isOpen, index, count, onClose, onChange]);

  if (!isOpen) return null;

  const item = items[index];

  return (
    <div className="gallery-lightbox" role="dialog" aria-modal="true" aria-label={item.title} onClick={onClose}>
      <div className="gallery-lightbox-inner" onClick={(event) => event.stopPropagation()}>
        <button ref={closeRef} type="button" className="gallery-lightbox-close" onClick={onClose} aria-label="Close">
          <X size={22} />
        </button>

        {count > 1 && (
          <button
            type="button"
            className="gallery-lightbox-nav prev"
            onClick={() => onChange((index - 1 + count) % count)}
            aria-label="Previous photo"
          >
            <ChevronLeft size={26} />
          </button>
        )}

        <img src={item.src} alt={item.alt || item.title || ""} />

        {count > 1 && (
          <button
            type="button"
            className="gallery-lightbox-nav next"
            onClick={() => onChange((index + 1) % count)}
            aria-label="Next photo"
          >
            <ChevronRight size={26} />
          </button>
        )}

        <div className="gallery-lightbox-caption">
          <div>
            <strong>{item.title}</strong>
            {item.caption && <span>{item.caption}</span>}
          </div>
          {item.link && (
            <Link to={item.link} onClick={onClose}>
              View product
            </Link>
          )}
          <small>
            {index + 1} / {count}
          </small>
        </div>
      </div>
    </div>
  );
}
