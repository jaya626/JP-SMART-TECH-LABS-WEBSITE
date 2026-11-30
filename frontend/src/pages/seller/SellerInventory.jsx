
import { useMemo, useState } from "react";
import {
  Search,
  Package,
  Boxes,
  AlertTriangle,
  XCircle,
  Plus,
  Minus,
  Eye,
  History,
  SlidersHorizontal,
  RefreshCw,
  X,
  ArrowDownToLine,
  ArrowUpFromLine,
  CheckCircle2,
} from "lucide-react";

import "../../styles/seller/seller-inventory.css";

const initialInventory = [
  {
    id: 1,
    name: "PLA White Filament",
    productId: "JP-PLA-WHT-001",
    category: "PLA",
    availableStock: 42,
    reservedStock: 5,
    threshold: 10,
    unit: "Rolls",
    movements: [
      { type: "Stock Added", quantity: 20, date: "2026-11-28", note: "New stock received" },
      { type: "Stock Deducted", quantity: 5, date: "2026-11-25", note: "Damaged material" },
    ],
  },
  {
    id: 2,
    name: "PETG Black Filament",
    productId: "JP-PETG-BLK-002",
    category: "PETG",
    availableStock: 8,
    reservedStock: 2,
    threshold: 10,
    unit: "Rolls",
    movements: [
      { type: "Stock Added", quantity: 10, date: "2026-11-26", note: "Supplier restock" },
    ],
  },
  {
    id: 3,
    name: "TPU Flexible Filament",
    productId: "JP-TPU-FLX-003",
    category: "TPU",
    availableStock: 0,
    reservedStock: 0,
    threshold: 5,
    unit: "Rolls",
    movements: [
      { type: "Stock Deducted", quantity: 12, date: "2026-11-27", note: "Stock sold" },
    ],
  },
  {
    id: 4,
    name: "PVA Support Filament",
    productId: "JP-PVA-SUP-004",
    category: "PVA",
    availableStock: 18,
    reservedStock: 3,
    threshold: 5,
    unit: "Rolls",
    movements: [],
  },
  {
    id: 5,
    name: "Custom 3D Printed Model",
    productId: "JP-CUS-MDL-005",
    category: "Custom Products",
    availableStock: 4,
    reservedStock: 1,
    threshold: 5,
    unit: "Units",
    movements: [],
  },
  {
    id: 6,
    name: "Engineering Prototype",
    productId: "JP-ENG-PRO-006",
    category: "Engineering",
    availableStock: 25,
    reservedStock: 4,
    threshold: 8,
    unit: "Units",
    movements: [],
  },
];

const getStatus = (item) => {
  if (item.availableStock <= 0) return "Out of Stock";
  if (item.availableStock <= item.threshold) return "Low Stock";
  return "In Stock";
};

const formatDate = (date) =>
  new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

export default function SellerInventory() {
  const [inventory, setInventory] = useState(initialInventory);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All Categories");
  const [statusFilter, setStatusFilter] = useState("All Status");
  const [selectedItem, setSelectedItem] = useState(null);
  const [activeModal, setActiveModal] = useState(null);
  const [quantity, setQuantity] = useState("");
  const [note, setNote] = useState("");
  const [threshold, setThreshold] = useState("");
  const [formError, setFormError] = useState("");

  const stats = useMemo(() => {
    return {
      total: inventory.length,
      inStock: inventory.filter((item) => getStatus(item) === "In Stock").length,
      lowStock: inventory.filter((item) => getStatus(item) === "Low Stock").length,
      outOfStock: inventory.filter((item) => getStatus(item) === "Out of Stock").length,
    };
  }, [inventory]);

  const filteredInventory = useMemo(() => {
    return inventory.filter((item) => {
      const matchesSearch =
        item.name.toLowerCase().includes(search.toLowerCase()) ||
        item.productId.toLowerCase().includes(search.toLowerCase());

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
    setActiveModal(null);
    setSelectedItem(null);
    setQuantity("");
    setNote("");
    setThreshold("");
    setFormError("");
  };

  const submitStockMovement = (event) => {
    event.preventDefault();

    const amount = Number(quantity);

    if (!Number.isInteger(amount) || amount <= 0) {
      setFormError("Enter a valid quantity greater than zero.");
      return;
    }

    if (activeModal === "deduct" && amount > selectedItem.availableStock) {
      setFormError("You cannot deduct more than the available stock.");
      return;
    }

    const movement = {
      type: activeModal === "restock" ? "Stock Added" : "Stock Deducted",
      quantity: amount,
      date: new Date().toISOString().slice(0, 10),
      note: note.trim() || (activeModal === "restock" ? "Stock restocked" : "Stock adjustment"),
    };

    setInventory((current) =>
      current.map((item) =>
        item.id === selectedItem.id
          ? {
              ...item,
              availableStock:
                activeModal === "restock"
                  ? item.availableStock + amount
                  : item.availableStock - amount,
              movements: [movement, ...item.movements],
            }
          : item
      )
    );

    closeModal();
  };

  const saveThreshold = (event) => {
    event.preventDefault();
    const amount = Number(threshold);

    if (!Number.isInteger(amount) || amount < 0) {
      setFormError("Enter a valid alert quantity (zero or more).");
      return;
    }

    setInventory((current) =>
      current.map((item) =>
        item.id === selectedItem.id ? { ...item, threshold: amount } : item
      )
    );

    closeModal();
  };

  const openThresholdModal = (item) => {
    setSelectedItem(item);
    setThreshold(String(item.threshold));
    setFormError("");
    setActiveModal("threshold");
  };

  const openHistory = (item) => {
    setSelectedItem(item);
    setActiveModal("history");
  };

  return (
    <div className="seller-inventory-page">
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
          }}
        >
          <RefreshCw size={16} />
          Reset Filters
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
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
            >
              <option>All Categories</option>
              <option>PLA</option>
              <option>PETG</option>
              <option>TPU</option>
              <option>PVA</option>
              <option>Custom Products</option>
              <option>Engineering</option>
            </select>
          </div>

          <div className="inventory-filter">
            <select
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
                        <strong>{item.name}</strong>
                      </div>
                    </td>
                    <td className="inventory-product-id">{item.productId}</td>
                    <td>
                      <span className="inventory-category-tag">{item.category}</span>
                    </td>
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
                  <td colSpan="8">
                    <div className="inventory-empty">
                      <Package size={30} />
                      <strong>No products found</strong>
                      <span>Try changing your search or filters.</span>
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
              <button className="inventory-modal-close" onClick={closeModal}>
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
                  <span>Current Available Stock</span>
                  <strong>{selectedItem?.availableStock} {selectedItem?.unit}</strong>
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
                />

                {formError && <p className="inventory-form-error">{formError}</p>}

                <button className="inventory-submit-btn" type="submit">
                  {activeModal === "restock" ? (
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
                <button className="inventory-submit-btn" type="submit">
                  Save Alert Level
                </button>
              </form>
            )}

            {activeModal === "history" && (
              <div className="inventory-history-list">
                {selectedItem?.movements.length > 0 ? (
                  selectedItem.movements.map((movement, index) => (
                    <div className="inventory-history-item" key={`${movement.date}-${index}`}>
                      <div className={`inventory-history-icon ${movement.type === "Stock Added" ? "added" : "deducted"}`}>
                        {movement.type === "Stock Added" ? (
                          <ArrowDownToLine size={17} />
                        ) : (
                          <ArrowUpFromLine size={17} />
                        )}
                      </div>
                      <div className="inventory-history-content">
                        <strong>{movement.type}</strong>
                        <span>{movement.note}</span>
                        <small>{formatDate(movement.date)}</small>
                      </div>
                      <b className={movement.type === "Stock Added" ? "positive" : "negative"}>
                        {movement.type === "Stock Added" ? "+" : "-"}{movement.quantity}
                      </b>
                    </div>
                  ))
                ) : (
                  <div className="inventory-history-empty">
                    <History size={28} />
                    <strong>No stock movements yet</strong>
                    <span>Restock or adjust this product to see its history.</span>
                  </div>
                )}
              </div>
            )}

            <button className="inventory-cancel-btn" onClick={closeModal}>
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
