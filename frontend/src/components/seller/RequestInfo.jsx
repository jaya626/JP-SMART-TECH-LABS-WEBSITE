import { useEffect, useState } from "react";
import { Download, FileBox, FileText, MessageCircle, User } from "lucide-react";

import { getCustomRequestFileUrl } from "../../services/sellerService";
import { formatRupees } from "../../utils/sellerFormat";

const whatsappLink = (phone) => {
  const digits = String(phone || "").replace(/\D/g, "");
  return digits ? `https://wa.me/${digits.length === 10 ? `91${digits}` : digits}` : null;
};

const LINKS = {
  Email: (value) => `mailto:${value}`,
  Phone: (value) => `tel:${value}`,
  "Other phone": (value) => `tel:${value}`,
  "Reference link": (value) => value,
};

function Rows({ rows }) {
  return (
    <dl className="request-rows">
      {rows.map(([label, value]) => {
        const href = LINKS[label]?.(value);
        const outside = label === "Reference link";
        return (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              {href
                ? <a href={href} {...(outside && { target: "_blank", rel: "noopener noreferrer nofollow" })}>{value}</a>
                : value}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

// Links to the customer's photos, by the index of the file.
export const loadPhotoLinks = async (requestId, files) =>
  Object.fromEntries(
    await Promise.all(files.filter((file) => file.photo).map(async ({ index }) =>
      [index, await getCustomRequestFileUrl(requestId, index).then(({ url }) => url, () => null)]))
  );

/** Everything the customer sent: details, products, words, files and photos. */
export default function RequestInfo({ requestId, details, onDownload, busy }) {
  const [photos, setPhotos] = useState({});
  const hasPhotos = details.files.some((file) => file.photo);
  const phone = details.customer.find(([label]) => label === "Phone")?.[1];
  const chat = whatsappLink(phone);

  useEffect(() => {
    if (!hasPhotos) return undefined;
    let active = true;
    loadPhotoLinks(requestId, details.files).then((links) => active && setPhotos(links));
    return () => { active = false; };
    // The files of a request never change.
  }, [requestId, hasPhotos]);

  return (
    <>
      <div className="custom-detail-section">
        <h3><User size={17} /> Customer</h3>
        <Rows rows={details.customer} />
        {chat && (
          <a className="custom-contact-link" href={chat} target="_blank" rel="noreferrer">
            <MessageCircle size={15} /> Message on WhatsApp
          </a>
        )}
      </div>

      <div className="custom-detail-section">
        <h3><FileText size={17} /> What they asked for</h3>
        <Rows rows={details.project} />

        {details.items.length > 0 && (
          <div className="custom-bulk-scroll">
            <table className="custom-bulk-items">
              <thead>
                <tr><th>Product</th><th>Pieces</th><th>Shop price</th><th>Offer</th><th>Total</th></tr>
              </thead>
              <tbody>
                {details.items.map((item) => (
                  <tr key={item.productId}>
                    <td><a href={`/product/${item.productId}`} target="_blank" rel="noreferrer">{item.name}</a></td>
                    <td>{item.quantity}</td>
                    <td>{formatRupees(item.pricePaise)}</td>
                    <td>{item.discountPercent ? `${item.discountPercent}%` : "-"}</td>
                    <td>{formatRupees(item.totalPaise)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr><th colSpan="4">Total shown to the customer, without delivery</th><td>{formatRupees(details.itemsTotal)}</td></tr>
              </tfoot>
            </table>
          </div>
        )}

        {details.description && <p className="custom-description request-words">{details.description}</p>}
        {details.notes && <p className="custom-description request-words"><strong>Notes: </strong>{details.notes}</p>}
      </div>

      <div className="custom-detail-section">
        <h3><FileBox size={17} /> Files {details.files.length > 0 && `(${details.files.length})`}</h3>
        {details.files.length === 0 ? (
          <p className="request-none">The customer sent no files.</p>
        ) : (
          <ul className="custom-file-list">
            {details.files.map((file) => (
              <li key={file.index}>
                {photos[file.index] && <img src={photos[file.index]} alt={file.name} />}
                <div>
                  <strong title={file.name}>{file.name}</strong>
                  <span>{[file.size, ...file.rows.map(([label, value]) => `${label}: ${value}`)].filter(Boolean).join(" · ")}</span>
                </div>
                <button
                  type="button"
                  className="custom-secondary-button"
                  onClick={() => onDownload(file.index)}
                  disabled={busy}
                  aria-label={`Download ${file.name}`}
                >
                  <Download size={15} /> Download
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
