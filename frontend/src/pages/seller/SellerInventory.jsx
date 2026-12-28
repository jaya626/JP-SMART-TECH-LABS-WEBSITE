import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Search,
  Package,
  Boxes,
  AlertTriangle,
  XCircle,
  Plus,
  Minus,
  History,
  SlidersHorizontal,
  RefreshCw,
  X,
  ArrowDownToLine,
  ArrowUpFromLine,
  CheckCircle2,
  Loader2,
} from "lucide-react";

import "../../styles/seller/seller-inventory.css";
import {
  getInventory,
  getStockMovements,
  adjustStock,
  updateStockSettings,
} from "../../services/sellerService";
import { getApiErrorMessage } from "../../services/api";
import { formatDate } from "../../utils/sellerFormat";
import { SellerError, SellerLoading, SellerNotice } from "../../components/seller/SellerState";

const UNIT = "Units";

// Available = on hand minus what is reserved for open orders.
const getStatus = (item) => {
  if (item.availableStock <= 0) return "Out of Stock";
  if (item.availableStock <= item.threshold) return "Low Stock";
  return "In Stock";
};

const toViewItem = (product) => {
  const stock = product.inventory || {};
  const onHand = stock.quantity_on_hand ?? 0;
  const reserved = stock.quantity_reserved ?? 0;

  return {
    id: product.id,
    name: product.name,
    productId: product.sku,
    category: product.categories?.name || "Uncategorised",
    status: product.status,
    onHand,
    reservedStock: reserved,
    availableStock: Math.max(0, onHand - reserved),
    threshold: stock.low_stock_threshold ?? 5,
    trackInventory: stock.track_inventory !== false,
    updatedAt: stock.updated_at,
    unit: UNIT,
  };
};

export default function SellerInventory() {
  const [inventory, setInventory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState(null);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All Categories");
  const [statusFilter, setStatusFilter] = useState("All Status");
  const [selectedItem, setSelectedItem] = useState(null);
  const [activeModal, setActiveModal] = useState(null);
  const [quantity, setQuantity] = useState("");
  const [note, setNote] = useState("");
  const [threshold, setThreshold] = useState("");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [movements, setMovements] = useState([]);
  const [movementsLoading, setMovementsLoading] = useState(false);
  const [movementsError, setMovementsError] = useState("");

  const closeNotice = useCallback(() => setNotice(null), []);

  const loadInventory = useCallback(async () => {
    const list = await getInventory();
    setInventory((list || []).map(toViewItem));
  }, []);

  const loadPage = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      await loadInventory();
    } catch (error) {
      setLoadError(getApiErrorMessage(error, "Unable to load inventory."));
    } finally {
      setLoading(false);
    }
  }, [loadInventory]);

  useEffect(() => {
    loadPage();
  }, [loadPage]);

  const categoryNames = useMemo(
    () => [...new Set(inventory.map((item) => item.category))].sort(),
    [inventory]
  );

  const stats = useMemo(() => {
    return {
      total: inventory.length,
      inStock: inventory.filter((item) => getStatus(item) === "In Stock").length,
      lowStock: inventory.filter((item) => getStatus(item) === "Low Stock").length,
      outOfStock: inventory.filter((item) => getStatus(item) === "Out of Stock").length,
    };
  }, [inventory]);

  const filteredInventory = useMemo(() => {
    const term = search.trim().toLowerCase();

    return inventory.filter((item) => {
      const matchesSearch =
        !term ||
        item.name.toLowerCase().includes(term) ||
        (item.productId || "").toLowerCase().includes(term);

      const matchesCategory =
        categoryFilter === "All Categories" || item.category === categoryFilter;

      const matchesStatus =
        statusFilter === "All Status" || getStatus(item) === statusFilter;

      return matchesSearch && matchesCategory && matchesStatus;
    });
  }, [inventory, search, categoryFilter, statusFilter]);

  const openStockModal = (item, type) => {
    setSelectedItem(item);
    setActiveModal(type);
    setQuantity("");
    setNote("");
    setFormError("");
  };

  const closeModal = () => {
    if (saving) return;
    setActiveModal(null);
    setSelectedItem(null);
    setQuantity("");
    setNote("");
    setThreshold("");
    setFormError("");
    setMovements([]);
    setMovementsError("");
  };

  const submitStockMovement = async (event) => {
    event.preventDefault();

    const amount = Number(quantity);

    if (!Number.isInteger(amount) || amount <= 0) {
      setFormError("Enter a valid quantity greater than zero.");
      return;
    }

    if (activeModal === "deduct" && amount > selectedItem.onHand - selectedItem.reservedStock) {
      setFormError(
        selectedItem.reservedStock > 0
          ? `You can deduct at most ${selectedItem.onHand - selectedItem.reservedStock}; ${selectedItem.reservedStock} are reserved for orders.`
          : "You cannot deduct more than the available stock."
      );
      return;
    }

    setSaving(true);
    setFormError("");

    try {
      await adjustStock(selectedItem.id, {
        mode: activeModal === "restock" ? "add" : "remove",
        quantity: amount,
        reason: note.trim() || undefined,
      });
      setNotice({
        type: "success",
        text: `${activeModal === "restock" ? "Added" : "Deducted"} ${amount} ${UNIT.toLowerCase()} for ${selectedItem.name}.`,
      });
      setSaving(false);
      closeModal();
      await loadInventory();
    } catch (error) {
      setFormError(getApiErrorMessage(error, "Unable to update the stock."));
    } finally {
      setSaving(false);
    }
  };

  const saveThreshold = async (event) => {
    event.preventDefault();
    const amount = Number(threshold);

    if (!Number.isInteger(amount) || amount < 0) {
      setFormError("Enter a valid alert quantity (zero or more).");
      return;
    }

    setSaving(true);
    setFormError("");

    try {
      await updateStockSettings(selectedItem.id, { lowStockThreshold: amount });
      setNotice({ type: "success", text: "Low stock alert level saved." });
      setSaving(false);
      closeModal();
      await loadInventory();
    } catch (error) {
      setFormError(getApiErrorMessage(error, "Unable to save the alert level."));
    } finally {
      setSaving(false);
    }
  };

  const openThresholdModal = (item) => {
    setSelectedItem(item);
    setThreshold(String(item.threshold));
    setFormError("");
    setActiveModal("threshold");
  };

  const openHistory = async (item) => {
    setSelectedItem(item);
    setActiveModal("history");
    setMovements([]);
    setMovementsError("");
    setMovementsLoading(true);

    try {
      setMovements((await getStockMovements(item.id)) || []);
    } catch (error) {
      setMovementsError(getApiErrorMessage(error, "Unable to load stock history."));
    } finally {
      setMovementsLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="seller-inventory-page">
        <SellerLoading label="Loading inventory..." />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="seller-inventory-page">
        <SellerError message={loadError} onRetry={loadPage} />
      </div>
    );
  }

  return (
    <div className="seller-inventory-page">
      <SellerNotice notice={notice} onClose={closeNotice} />

      <div className="inventory-heading">
        <div>
          <span className="inventory-eyebrow">INVENTORY CONTROL</span>
          <h1>Inventory Management</h1>
          <p>Monitor stock levels, manage restocking and track inventory movements.</p>
        </div>

        <button
          className="inventory-refresh-btn"
          onClick={() => {
            setSearch("");
            setCategoryFilter("All Categories");
            setStatusFilter("All Status");
            loadPage();
          }}
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

      <div className="inventory-stats-grid">
        <div className="inventory-stat-card">
          <div className="inventory-stat-icon purple">
            <Boxes size={21} />
          </div>
          <div>
            <span>Total Products</span>
            <h2>{stats.total}</h2>
            <small>Products tracked</small>
          </div>
        </div>

        <div className="inventory-stat-card">
          <div className="inventory-stat-icon green">
            <CheckCircle2 size={21} />
          </div>
          <div>
            <span>In Stock</span>
            <h2>{stats.inStock}</h2>
            <small>Healthy stock levels</small>
          </div>
        </div>

        <div className="inventory-stat-card">
          <div className="inventory-stat-icon orange">
            <AlertTriangle size={21} />
          </div>
          <div>
            <span>Low Stock</span>
            <h2>{stats.lowStock}</h2>
            <small>Restocking recommended</small>
          </div>
        </div>

        <div className="inventory-stat-card">
          <div className="inventory-stat-icon red">
            <XCircle size={21} />
          </div>
          <div>
            <span>Out of Stock</span>
            <h2>{stats.outOfStock}</h2>
            <small>Unavailable products</small>
          </div>
        </div>
      </div>

      {stats.lowStock + stats.outOfStock > 0 && (
      <div className="inventory-alert-banner">
        <div className="inventory-alert-symbol">
          <AlertTriangle size={20} />
        </div>
        <div>
          <strong>Stock level attention required</strong>
          <p>
            {stats.lowStock + stats.outOfStock} product(s) need attention.
            Review low-stock and unavailable items.
          </p>
        </div>
      </div>
      )}

      <section className="inventory-catalogue">
        <div className="inventory-catalogue-header">
          <div>
            <h2>Inventory Catalogue</h2>
            <p>View and manage your product stock levels.</p>
          </div>
          <span className="inventory-count">{filteredInventory.length} Products</span>
        </div>

        <div className="inventory-toolbar">
          <div className="inventory-search">
            <Search size={18} />
            <input
              type="text"
              placeholder="Search product name or ID..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          <div className="inventory-filter">
            <SlidersHorizontal size={16} />
            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
            >
              <option>All Categories</option>
              {categoryNames.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </div>

          <div className="inventory-filter">
            <select
              aria-label="Filter by stock status"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option>All Status</option>
              <option>In Stock</option>
              <option>Low Stock</option>
              <option>Out of Stock</option>
            </select>
          </div>
        </div>

        <div className="inventory-table-wrapper">
          <table className="inventory-table">
            <thead>
              <tr>
                <th>PRODUCT</th>
                <th>PRODUCT ID</th>
                <th>CATEGORY</th>
                <th>ON HAND</th>
                <th>AVAILABLE</th>
                <th>RESERVED</th>
                <th>LOW STOCK ALERT</th>
                <th>STATUS</th>
                <th>ACTIONS</th>
              </tr>
            </thead>

            <tbody>
              {filteredInventory.map((item) => {
                const status = getStatus(item);

                return (
                  <tr key={item.id}>
                    <td>
                      <div className="inventory-product-cell">
                        <div className="inventory-product-icon">
                          <Package size={19} />
                        </div>
                        <div>
                          <strong>{item.name}</strong>
                          {item.status === "draft" && <small> (Draft)</small>}
                        </div>
                      </div>
                    </td>
                    <td className="inventory-product-id">{item.productId}</td>
                    <td>
                      <span className="inventory-category-tag">{item.category}</span>
                    </td>
                    <td>{item.onHand} {item.unit}</td>
                    <td>
                      <strong className="inventory-quantity">
                        {item.availableStock} {item.unit}
                      </strong>
                    </td>
                    <td>{item.reservedStock} {item.unit}</td>
                    <td>{item.threshold} {item.unit}</td>
                    <td>
                      <span className={`inventory-status ${status.toLowerCase().replaceAll(" ", "-")}`}>
                        {status}
                      </span>
                    </td>
                    <td>
                      <div className="inventory-actions">
                        <button
                          title="Restock"
                          className="inventory-action restock"
                          onClick={() => openStockModal(item, "restock")}
                        >
                          <Plus size={16} />
                        </button>
                        <button
                          title="Deduct stock"
                          className="inventory-action deduct"
                          onClick={() => openStockModal(item, "deduct")}
                        >
                          <Minus size={16} />
                        </button>
                        <button
                          title="View stock history"
                          className="inventory-action history"
                          onClick={() => openHistory(item)}
                        >
                          <History size={16} />
                        </button>
                        <button
                          title="Edit low stock alert"
                          className="inventory-action settings"
                          onClick={() => openThresholdModal(item)}
                        >
                          <SlidersHorizontal size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {filteredInventory.length === 0 && (
                <tr>
                  <td colSpan="9">
                    <div className="inventory-empty">
                      <Package size={30} />
                      <strong>No products found</strong>
                      <span>
                        {inventory.length
                          ? "Try changing your search or filters."
                          : "Add products on the My Products page to manage their stock."}
                      </span>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {activeModal && (
        <div className="inventory-modal-overlay" onClick={closeModal}>
          <div
            className="inventory-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="inventory-modal-header">
              <div>
                <span>INVENTORY MANAGEMENT</span>
                <h2>
                  {activeModal === "restock" && "Add Stock"}
                  {activeModal === "deduct" && "Deduct Stock"}
                  {activeModal === "threshold" && "Low Stock Alert"}
                  {activeModal === "history" && "Stock Movement History"}
                </h2>
              </div>
              <button className="inventory-modal-close" onClick={closeModal} disabled={saving} aria-label="Close">
                <X size={20} />
              </button>
            </div>

            <div className="inventory-modal-product">
              <div className="inventory-product-icon">
                <Package size={20} />
              </div>
              <div>
                <strong>{selectedItem?.name}</strong>
                <span>{selectedItem?.productId}</span>
              </div>
            </div>

            {activeModal === "restock" || activeModal === "deduct" ? (
              <form onSubmit={submitStockMovement}>
                <div className="inventory-current-stock">
                  <span>Stock on Hand{selectedItem?.reservedStock ? ` (${selectedItem.reservedStock} reserved)` : ""}</span>
                  <strong>{selectedItem?.onHand} {selectedItem?.unit}</strong>
                </div>

                <label className="inventory-form-label">
                  {activeModal === "restock" ? "Quantity to Add" : "Quantity to Deduct"}
                </label>
                <input
                  className="inventory-form-input"
                  type="number"
                  min="1"
                  step="1"
                  value={quantity}
                  onChange={(event) => setQuantity(event.target.value)}
                  placeholder="Enter quantity"
                  required
                />

                <label className="inventory-form-label">Reason / Note</label>
                <textarea
                  className="inventory-form-input inventory-textarea"
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder={
                    activeModal === "restock"
                      ? "e.g. New stock received from supplier"
                      : "e.g. Damaged material or stock adjustment"
                  }
                  rows="3"
                  maxLength={300}
                />

                {formError && <p className="inventory-form-error">{formError}</p>}

                <button className="inventory-submit-btn" type="submit" disabled={saving}>
                  {saving ? (
                    <><Loader2 size={17} className="seller-spin" /> Saving...</>
                  ) : activeModal === "restock" ? (
                    <><ArrowDownToLine size={17} /> Add Stock</>
                  ) : (
                    <><ArrowUpFromLine size={17} /> Deduct Stock</>
                  )}
                </button>
              </form>
            ) : null}

            {activeModal === "threshold" && (
              <form onSubmit={saveThreshold}>
                <p className="inventory-modal-description">
                  Set the minimum stock quantity. The product will be marked
                  as low stock when its available quantity reaches this level.
                </p>
                <label className="inventory-form-label">Alert Quantity</label>
                <input
                  className="inventory-form-input"
                  type="number"
                  min="0"
                  step="1"
                  value={threshold}
                  onChange={(event) => setThreshold(event.target.value)}
                  required
                />
                {formError && <p className="inventory-form-error">{formError}</p>}
                <button className="inventory-submit-btn" type="submit" disabled={saving}>
                  {saving ? "Saving..." : "Save Alert Level"}
                </button>
              </form>
            )}

            {activeModal === "history" && (
              <div className="inventory-history-list">
                {movementsLoading ? (
                  <div className="inventory-history-empty">
                    <Loader2 size={28} className="seller-spin" />
                    <strong>Loading stock history...</strong>
                  </div>
                ) : movementsError ? (
                  <div className="inventory-history-empty">
                    <AlertTriangle size={28} />
                    <strong>{movementsError}</strong>
                  </div>
                ) : movements.length > 0 ? (
                  movements.map((movement) => {
                    const added = movement.direction === "in";
                    return (
                      <div className="inventory-history-item" key={movement.id}>
                        <div className={`inventory-history-icon ${added ? "added" : "deducted"}`}>
                          {added ? (
                            <ArrowDownToLine size={17} />
                          ) : (
                            <ArrowUpFromLine size={17} />
                          )}
                        </div>
                        <div className="inventory-history-content">
                          <strong>{movement.label}</strong>
                          <span>{movement.reason || "—"}</span>
                          <small>{formatDate(movement.created_at, true)}</small>
                        </div>
                        <b className={added ? "positive" : "negative"}>
                          {added ? "+" : "-"}{movement.quantity}
                        </b>
                      </div>
                    );
                  })
                ) : (
                  <div className="inventory-history-empty">
                    <History size={28} />
                    <strong>No stock movements yet</strong>
                    <span>Restock or adjust this product to see its history.</span>
                  </div>
                )}
              </div>
            )}

            <button className="inventory-cancel-btn" onClick={closeModal} disabled={saving}>
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
