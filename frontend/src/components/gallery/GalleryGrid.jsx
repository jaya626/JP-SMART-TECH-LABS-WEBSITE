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
            <img src={item.src} alt={item.alt || item.title || ""} loading="lazy" decoding="async" />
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
