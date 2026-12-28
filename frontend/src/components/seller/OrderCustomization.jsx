import { useCallback, useEffect, useState } from "react";
import { Download } from "lucide-react";

import { getApiErrorMessage } from "../../services/api";
import { getSellerOrderFiles } from "../../services/sellerService";
import { customizationItems } from "../../utils/customization";
import "../../styles/customization-fields.css";

// Viewing and download links for the customer's files in the open order.
export function useOrderFiles(order) {
  const orderId = order?.id;
  const hasFiles = Boolean(
    order?.items.some((item) => customizationItems(item.customization).some((detail) => detail.path))
  );
  const [state, setState] = useState({ links: {}, loading: false, error: "" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setState({ links: {}, loading: hasFiles, error: "" });
    if (!hasFiles) return undefined;

    let current = true;
    getSellerOrderFiles(orderId)
      .then((files) => {
        if (!current) return;
        const links = Object.fromEntries(
          (files || []).map((file) => [`${file.order_item_id}:${file.field_id}`, file])
        );
        setState({ links, loading: false, error: "" });
      })
      .catch((error) => {
        if (!current) return;
        setState({
          links: {},
          loading: false,
          error: getApiErrorMessage(error, "Unable to load the customer's files."),
        });
      });

    return () => {
      current = false;
    };
  }, [orderId, hasFiles, attempt]);

  const reload = useCallback(() => setAttempt((value) => value + 1), []);

  return { ...state, reload };
}

// What the customer asked for on one order line.
export default function OrderCustomization({ item, files }) {
  const details = customizationItems(item.customization);
  if (details.length === 0) return null;

  return (
    <div className="order-customization">
      <h4>Customer&apos;s details</h4>

      {details.map((detail) => {
        const link = files.links[`${item.id}:${detail.field_id}`];

        return (
          <div className="order-customization-item" key={detail.field_id}>
            <span>{detail.label}</span>

            {detail.type === "text" ? (
              <p>{detail.value}</p>
            ) : (
              <>
                {link?.url && detail.type === "image" && (
                  <a href={link.url} target="_blank" rel="noopener noreferrer">
                    <img src={link.url} alt={`${detail.label} from the customer`} />
                  </a>
                )}
                {link?.url && detail.type === "video" && (
                  <video src={link.url} controls preload="metadata" />
                )}
                <p>{detail.name}</p>
                {link?.download_url ? (
                  <a className="order-customization-download" href={link.download_url}>
                    <Download size={14} />
                    Download {detail.type === "video" ? "video" : "photo"}
                  </a>
                ) : (
                  <small>
                    {files.loading ? "Loading file..." : files.error || "This file is not available."}{" "}
                    {!files.loading && (
                      <button type="button" onClick={files.reload}>
                        Try again
                      </button>
                    )}
                  </small>
                )}
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
