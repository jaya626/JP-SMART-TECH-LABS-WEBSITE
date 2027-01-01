import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { BadgePercent, Check, LoaderCircle, Minus, Package, Plus, Search, Trash2 } from "lucide-react";

import { useProductPages, useProductsById } from "../../queries/catalog";
import { getCustomPrintPricing } from "../../services/customPrintService";
import { formatPaise } from "../../utils/orderFormat";
import BulkDetailsForm from "./BulkDetailsForm";
import {
  BULK_MAX_QUANTITY,
  BULK_MIN_QUANTITY,
  fixQuantity,
  MAX_BULK_PRODUCTS,
  offerSteps,
  priceItem,
  readItems,
  shopPricePaise,
  writeItems,
} from "./bulkOrder";

const imageOf = (product) => {
  const images = product?.product_images || [];
  const image = images.find((item) => item.is_primary) || images[0];
  return image?.image_url || image?.public_url || image?.url || null;
};

function Photo({ product }) {
  const src = imageOf(product);
  return src
    ? <img src={src} alt="" loading="lazy" />
    : <span className="bulk-no-photo"><Package size={26} aria-hidden="true" /></span>;
}

// The number can be typed freely; it is put right (20 or more) on leaving the box.
function QuantityBox({ name, quantity, onChange }) {
  const [draft, setDraft] = useState(null);
  const step = quantity >= 100 ? 10 : 5;
  const commit = () => {
    if (draft !== null) onChange(fixQuantity(draft));
    setDraft(null);
  };
  return (
    <div className="bulk-stepper" role="group" aria-label={`Quantity of ${name}`}>
      <button type="button" onClick={() => onChange(fixQuantity(quantity - step))} disabled={quantity <= BULK_MIN_QUANTITY} aria-label="Fewer">
        <Minus size={14} />
      </button>
      <input
        type="number"
        inputMode="numeric"
        min={BULK_MIN_QUANTITY}
        max={BULK_MAX_QUANTITY}
        value={draft ?? quantity}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => event.key === "Enter" && commit()}
        aria-label={`Pieces of ${name}`}
      />
      <button type="button" onClick={() => onChange(fixQuantity(quantity + step))} disabled={quantity >= BULK_MAX_QUANTITY} aria-label="More">
        <Plus size={14} />
      </button>
    </div>
  );
}

// Choose products from the shop, see the bulk offer, send the request.
export default function BulkProducts() {
  const [searchParams, setSearchParams] = useSearchParams();
  const items = useMemo(() => readItems(searchParams), [searchParams]);
  const [search, setSearch] = useState("");
  const term = useDeferredValue(search.trim());
  const [step, setStep] = useState("choose"); // then "details", then "sent"
  const top = useRef(null);

  const setItems = (next) =>
    setSearchParams(next.length ? { items: writeItems(next) } : {}, { replace: true, preventScrollReset: true });
  const setQuantity = (productId, quantity) =>
    setItems(items.map((item) => (item.productId === productId ? { ...item, quantity } : item)));
  const remove = (productId) => setItems(items.filter((item) => item.productId !== productId));
  const add = (productId) => setItems([...items, { productId, quantity: BULK_MIN_QUANTITY }]);

  const pages = useProductPages({ limit: 12, sort: "newest", ...(term.length > 1 ? { search: term } : {}) });
  const products = pages.data?.pages.flatMap((page) => page?.data || []) || [];
  const chosen = useProductsById(items.map((item) => item.productId));

  // No offer is shown unless the seller's own discounts have loaded.
  const { data: pricing } = useQuery({ queryKey: ["custom-print-pricing"], queryFn: getCustomPrintPricing, staleTime: 5 * 60 * 1000 });
  const tiers = pricing?.bulkTiers || [];
  const steps = offerSteps(tiers);

  const lines = items.map((item, index) => {
    const { data, isPending, isError } = chosen[index];
    const product = data?.data;
    return { ...item, product, isPending, missing: isError || (!isPending && !product), ...priceItem(product, item.quantity, tiers) };
  });
  const ready = lines.length > 0 && lines.every((line) => line.product);
  const pieces = lines.reduce((sum, line) => sum + line.quantity, 0);
  const fullPaise = lines.reduce((sum, line) => sum + line.pricePaise * line.quantity, 0);
  const totalPaise = lines.reduce((sum, line) => sum + line.totalPaise, 0);

  // Nothing left to send: back to choosing.
  const showing = step === "details" && !ready ? "choose" : step;
  const shown = useRef(showing);
  useEffect(() => {
    if (shown.current !== showing) top.current?.scrollIntoView({ block: "start" });
    shown.current = showing;
  }, [showing]);

  return (
    <div className="bulk-shop" ref={top}>
      <div className="bulk-main">
        {steps.length > 0 && showing === "choose" && (
          <ul className="bulk-offers" aria-label="Bulk offers, for each product">
            {steps.map(({ from, to, percent }) => (
              <li key={from}>
                <strong>{percent}% off</strong>
                <span>{to ? `${from} to ${to} pieces` : `${from}+ pieces`}</span>
              </li>
            ))}
          </ul>
        )}

        {showing === "choose" ? (
          <>
            <label className="bulk-search">
              <Search size={17} aria-hidden="true" />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search shop products"
                aria-label="Search shop products"
                maxLength={100}
              />
            </label>

            {pages.isPending ? (
              <p className="bulk-state" role="status"><LoaderCircle size={20} className="bulk-spin" /> Loading products...</p>
            ) : pages.isError && !products.length ? (
              <p className="bulk-state" role="alert">
                The products could not be loaded.{" "}
                <button type="button" className="quote-link" onClick={() => pages.refetch()}>Try again</button>
              </p>
            ) : !products.length ? (
              <p className="bulk-state">
                No products found. Want something else made? <Link to="/bulk-order/custom">Order a customised product</Link>.
              </p>
            ) : (
              <ul className="bulk-grid">
                {products.map((product) => {
                  const id = product.id.toLowerCase();
                  const item = items.find((entry) => entry.productId === id);
                  return (
                    <li key={product.id} className={`bulk-card${item ? " is-chosen" : ""}`}>
                      <div className="bulk-card-photo">
                        <Photo product={product} />
                        {item && <span className="bulk-tick"><Check size={14} aria-hidden="true" /> Added</span>}
                      </div>
                      <div className="bulk-card-body">
                        <h3>
                          <Link to={`/product/${product.id}`}>{product.name}</Link>
                        </h3>
                        <p>{formatPaise(shopPricePaise(product))} <span>each in the shop</span></p>
                        {item ? (
                          <QuantityBox name={product.name} quantity={item.quantity} onChange={(quantity) => setQuantity(id, quantity)} />
                        ) : (
                          <button
                            type="button"
                            className="quote-secondary bulk-add"
                            onClick={() => add(id)}
                            disabled={items.length >= MAX_BULK_PRODUCTS}
                          >
                            <Plus size={15} /> Add {BULK_MIN_QUANTITY} pieces
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            {pages.hasNextPage && (
              <button type="button" className="quote-secondary bulk-more" onClick={() => pages.fetchNextPage()} disabled={pages.isFetchingNextPage}>
                {pages.isFetchingNextPage ? "Loading..." : "Show more products"}
              </button>
            )}
          </>
        ) : (
          <section className="bulk-panel" aria-labelledby="bulk-details-title">
            {showing === "details" && <h2 id="bulk-details-title">Your details</h2>}
            <BulkDetailsForm
              kind="products"
              items={items}
              names={lines.map((line) => line.product?.name || "Product")}
              onSent={() => setStep("sent")}
              onBack={() => setStep("choose")}
            />
          </section>
        )}
      </div>

      <aside className="bulk-panel bulk-summary" aria-labelledby="bulk-summary-title">
        <h2 id="bulk-summary-title">{showing === "sent" ? "What you asked for" : "Your bulk order"}</h2>

        {!lines.length ? (
          <p className="bulk-empty">
            Add products from the list. Bulk orders start at {BULK_MIN_QUANTITY} pieces of each product.
          </p>
        ) : (
          <>
            <ul className="bulk-lines">
              {lines.map((line) => (
                <li key={line.productId}>
                  <div className="bulk-line-photo"><Photo product={line.product} /></div>
                  <div>
                    <strong>{line.product?.name || (line.missing ? "No longer available" : "Loading...")}</strong>
                    {line.product && (
                      <span>
                        {line.quantity} × {formatPaise(line.pricePaise)}
                        {line.percent > 0 && <em>{line.percent}% off</em>}
                      </span>
                    )}
                  </div>
                  {line.product && <b>{formatPaise(line.totalPaise)}</b>}
                  {showing !== "sent" && (
                    <button type="button" className="bulk-remove" onClick={() => remove(line.productId)} aria-label={`Remove ${line.product?.name || "product"}`}>
                      <Trash2 size={15} />
                    </button>
                  )}
                </li>
              ))}
            </ul>

            {ready && (
              <dl className="bulk-totals">
                <div><dt>Pieces</dt><dd>{pieces.toLocaleString("en-IN")}</dd></div>
                {totalPaise < fullPaise && (
                  <>
                    <div><dt>Shop price</dt><dd>{formatPaise(fullPaise)}</dd></div>
                    <div className="bulk-saving"><dt><BadgePercent size={15} aria-hidden="true" /> Bulk offer</dt><dd>− {formatPaise(fullPaise - totalPaise)}</dd></div>
                  </>
                )}
                <div className="bulk-grand"><dt>Estimated total</dt><dd>{formatPaise(totalPaise)}</dd></div>
              </dl>
            )}
            <p className="bulk-note">Delivery is extra. We confirm the final price in your quotation; nothing is charged now.</p>
          </>
        )}

        {showing === "choose" && (
          <button type="button" className="quote-primary bulk-continue" disabled={!ready} onClick={() => setStep("details")}>
            Continue
          </button>
        )}
      </aside>
    </div>
  );
}
