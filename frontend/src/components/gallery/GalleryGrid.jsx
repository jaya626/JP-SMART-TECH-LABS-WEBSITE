import SmartImage from "../common/SmartImage";

// A grid of gallery photos. Each tile opens the lightbox at its index.
// items: [{ id, src, alt, title, caption }]
export default function GalleryGrid({ items = [], onOpen }) {
  return (
    <ul className="gallery-grid">
      {items.map((item, index) => (
        <li key={item.id} className="gallery-tile">
          <button
            type="button"
            onClick={() => onOpen?.(index)}
            aria-label={`View ${item.title || "photo"} larger`}
          >
            <SmartImage src={item.src} sizes="(max-width: 700px) 50vw, 360px" alt={item.alt || item.title || ""} loading="lazy" />
            <span className="gallery-tile-caption">
              <strong>{item.title}</strong>
              {item.caption && <small>{item.caption}</small>}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
