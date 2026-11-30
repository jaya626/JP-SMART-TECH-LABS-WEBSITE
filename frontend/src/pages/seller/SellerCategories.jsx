import { useMemo, useRef, useState } from "react";
import {
  Plus,
  Search,
  Filter,
  Pencil,
  Trash2,
  Eye,
  X,
  Upload,
  Image as ImageIcon,
  Package,
  FolderOpen,
  CheckCircle2,
  XCircle,
  AlertCircle,
} from "lucide-react";

import "../../styles/seller/seller-categories.css";

const initialCategories = [
  {
    id: "JPCAT001",
    name: "PLA Filament",
    description: "Easy-to-use filament suitable for everyday 3D printing.",
    image: "",
    status: "Active",
    products: 8,
  },
  {
    id: "JPCAT002",
    name: "PETG Filament",
    description: "Durable filament with improved strength and flexibility.",
    image: "",
    status: "Active",
    products: 5,
  },
  {
    id: "JPCAT003",
    name: "TPU Filament",
    description: "Flexible material for elastic and impact-resistant prints.",
    image: "",
    status: "Active",
    products: 3,
  },
  {
    id: "JPCAT004",
    name: "PVA Filament",
    description: "Water-soluble support material for complex 3D prints.",
    image: "",
    status: "Active",
    products: 2,
  },
  {
    id: "JPCAT005",
    name: "Custom 3D Prints",
    description: "Custom-designed and printed 3D models.",
    image: "",
    status: "Inactive",
    products: 0,
  },
];

const emptyForm = {
  name: "",
  description: "",
  status: "Active",
  image: "",
};

export default function SellerCategories() {
  const [categories, setCategories] = useState(initialCategories);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [showModal, setShowModal] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [imagePreview, setImagePreview] = useState("");
  const [error, setError] = useState("");
  const fileInputRef = useRef(null);

  const stats = useMemo(() => ({
    total: categories.length,
    active: categories.filter((item) => item.status === "Active").length,
    inactive: categories.filter((item) => item.status === "Inactive").length,
    empty: categories.filter((item) => item.products === 0).length,
  }), [categories]);

  const filteredCategories = useMemo(() => {
    return categories.filter((category) => {
      const matchesSearch =
        category.name.toLowerCase().includes(search.toLowerCase()) ||
        category.id.toLowerCase().includes(search.toLowerCase());

      const matchesStatus =
        statusFilter === "All" || category.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [categories, search, statusFilter]);

  const openAddModal = () => {
    setEditingCategory(null);
    setForm(emptyForm);
    setImagePreview("");
    setError("");
    setShowModal(true);
  };

  const openEditModal = (category) => {
    setEditingCategory(category);
    setForm({
      name: category.name,
      description: category.description,
      status: category.status,
      image: category.image,
    });
    setImagePreview(category.image || "");
    setError("");
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setEditingCategory(null);
    setForm(emptyForm);
    setImagePreview("");
    setError("");
  };

  const handleImageChange = (event) => {
    const file = event.target.files?.[0];

    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setError("Please select a valid image file.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError("Image size must be less than 5MB.");
      return;
    }

    const preview = URL.createObjectURL(file);

    setImagePreview(preview);
    setForm((previous) => ({ ...previous, image: preview }));
    setError("");
  };

  const handleSave = (event) => {
    event.preventDefault();

    if (!form.name.trim()) {
      setError("Please enter a category name.");
      return;
    }

    const duplicate = categories.some(
      (category) =>
        category.name.toLowerCase() === form.name.trim().toLowerCase() &&
        category.id !== editingCategory?.id
    );

    if (duplicate) {
      setError("A category with this name already exists.");
      return;
    }

    if (editingCategory) {
      setCategories((previous) =>
        previous.map((category) =>
          category.id === editingCategory.id
            ? {
                ...category,
                name: form.name.trim(),
                description: form.description.trim(),
                status: form.status,
                image: form.image,
              }
            : category
        )
      );
    } else {
      const nextNumber =
        Math.max(
          0,
          ...categories.map((category) =>
            Number(category.id.replace("JPCAT", "")) || 0
          )
        ) + 1;

      const newCategory = {
        id: `JPCAT${String(nextNumber).padStart(3, "0")}`,
        name: form.name.trim(),
        description: form.description.trim(),
        status: form.status,
        image: form.image,
        products: 0,
      };

      setCategories((previous) => [...previous, newCategory]);
    }

    closeModal();
  };

  const handleDelete = (category) => {
    const confirmed = window.confirm(
      `Are you sure you want to delete "${category.name}"?`
    );

    if (!confirmed) return;

    if (category.products > 0) {
      window.alert(
        "This category contains products. Move or remove those products before deleting it."
      );
      return;
    }

    setCategories((previous) =>
      previous.filter((item) => item.id !== category.id)
    );
  };

  const openDetails = (category) => {
    setSelectedCategory(category);
    setShowDetails(true);
  };

  const closeDetails = () => {
    setShowDetails(false);
    setSelectedCategory(null);
  };

  return (
    <div className="seller-categories-page">
      <div className="seller-categories-heading">
        <div>
          <span className="seller-page-eyebrow">STORE MANAGEMENT</span>
          <h1>Categories</h1>
          <p>Organize and manage your store product categories.</p>
        </div>

        <button className="category-add-btn" onClick={openAddModal}>
          <Plus size={19} />
          Add Category
        </button>
      </div>

      {/* Statistics */}
      <div className="category-stats-grid">
        <div className="category-stat-card">
          <div className="category-stat-icon purple">
            <FolderOpen size={21} />
          </div>
          <div>
            <span>Total Categories</span>
            <h2>{stats.total}</h2>
          </div>
        </div>

        <div className="category-stat-card">
          <div className="category-stat-icon green">
            <CheckCircle2 size={21} />
          </div>
          <div>
            <span>Active Categories</span>
            <h2>{stats.active}</h2>
          </div>
        </div>

        <div className="category-stat-card">
          <div className="category-stat-icon orange">
            <XCircle size={21} />
          </div>
          <div>
            <span>Inactive Categories</span>
            <h2>{stats.inactive}</h2>
          </div>
        </div>

        <div className="category-stat-card">
          <div className="category-stat-icon pink">
            <Package size={21} />
          </div>
          <div>
            <span>Without Products</span>
            <h2>{stats.empty}</h2>
          </div>
        </div>
      </div>

      {/* Catalogue */}
      <section className="category-catalogue">
        <div className="category-catalogue-heading">
          <div>
            <h2>Category Catalogue</h2>
            <p>View and manage all your product categories.</p>
          </div>
          <span className="category-total-label">
            {filteredCategories.length} Categories
          </span>
        </div>

        <div className="category-toolbar">
          <div className="category-search">
            <Search size={18} />
            <input
              type="text"
              placeholder="Search category name or ID..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          <div className="category-filter">
            <Filter size={17} />
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option value="All">All Status</option>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
          </div>
        </div>

        {filteredCategories.length === 0 ? (
          <div className="category-empty-state">
            <FolderOpen size={38} />
            <h3>No categories found</h3>
            <p>Try changing your search or add a new category.</p>
          </div>
        ) : (
          <div className="category-table-wrapper">
            <table className="seller-category-table">
              <thead>
                <tr>
                  <th>Category</th>
                  <th>Category ID</th>
                  <th>Products</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {filteredCategories.map((category) => (
                  <tr key={category.id}>
                    <td>
                      <div className="category-product-info">
                        <div className="category-image">
                          {category.image ? (
                            <img src={category.image} alt={category.name} />
                          ) : (
                            <ImageIcon size={23} />
                          )}
                        </div>

                        <div>
                          <strong>{category.name}</strong>
                          <span>
                            {category.description || "No description added"}
                          </span>
                        </div>
                      </div>
                    </td>

                    <td>
                      <span className="category-id">{category.id}</span>
                    </td>

                    <td>
                      <span className="category-product-count">
                        <Package size={15} />
                        {category.products}
                      </span>
                    </td>

                    <td>
                      <span
                        className={`category-status ${
                          category.status === "Active" ? "active" : "inactive"
                        }`}
                      >
                        {category.status}
                      </span>
                    </td>

                    <td>
                      <div className="category-action-buttons">
                        <button
                          title="View details"
                          onClick={() => openDetails(category)}
                        >
                          <Eye size={17} />
                        </button>

                        <button
                          title="Edit category"
                          onClick={() => openEditModal(category)}
                        >
                          <Pencil size={17} />
                        </button>

                        <button
                          className="delete"
                          title="Delete category"
                          onClick={() => handleDelete(category)}
                        >
                          <Trash2 size={17} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Add / Edit Modal */}
      {showModal && (
        <div className="category-modal-overlay" onClick={closeModal}>
          <div
            className="category-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="category-modal-header">
              <div>
                <h2>
                  {editingCategory ? "Edit Category" : "Add New Category"}
                </h2>
                <p>
                  {editingCategory
                    ? "Update your category information."
                    : "Create a new category for your store."}
                </p>
              </div>

              <button onClick={closeModal}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSave}>
              <label>Category Name *</label>
              <input
                type="text"
                placeholder="Enter category name"
                value={form.name}
                onChange={(event) =>
                  setForm({ ...form, name: event.target.value })
                }
              />

              <label>Description</label>
              <textarea
                placeholder="Write a short category description..."
                rows={4}
                value={form.description}
                onChange={(event) =>
                  setForm({ ...form, description: event.target.value })
                }
              />

              <label>Category Image</label>
              <div
                className="category-upload-box"
                onClick={() => fileInputRef.current?.click()}
              >
                {imagePreview ? (
                  <img src={imagePreview} alt="Category preview" />
                ) : (
                  <>
                    <Upload size={25} />
                    <strong>Upload category image</strong>
                    <span>PNG, JPG or WEBP · Maximum 5MB</span>
                  </>
                )}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                hidden
                onChange={handleImageChange}
              />

              <label>Category Status</label>
              <select
                value={form.status}
                onChange={(event) =>
                  setForm({ ...form, status: event.target.value })
                }
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>

              {error && (
                <div className="category-form-error">
                  <AlertCircle size={16} />
                  {error}
                </div>
              )}

              <div className="category-modal-actions">
                <button
                  type="button"
                  className="category-cancel-btn"
                  onClick={closeModal}
                >
                  Cancel
                </button>

                <button type="submit" className="category-save-btn">
                  {editingCategory ? "Save Changes" : "Create Category"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Category Details */}
      {showDetails && selectedCategory && (
        <div className="category-modal-overlay" onClick={closeDetails}>
          <div
            className="category-details-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="category-modal-header">
              <div>
                <h2>Category Details</h2>
                <p>Complete category information.</p>
              </div>
              <button onClick={closeDetails}>
                <X size={20} />
              </button>
            </div>

            <div className="category-details-image">
              {selectedCategory.image ? (
                <img
                  src={selectedCategory.image}
                  alt={selectedCategory.name}
                />
              ) : (
                <ImageIcon size={38} />
              )}
            </div>

            <h3>{selectedCategory.name}</h3>
            <p>{selectedCategory.description || "No description added."}</p>

            <div className="category-detail-row">
              <span>Category ID</span>
              <strong>{selectedCategory.id}</strong>
            </div>

            <div className="category-detail-row">
              <span>Products</span>
              <strong>{selectedCategory.products}</strong>
            </div>

            <div className="category-detail-row">
              <span>Status</span>
              <strong>{selectedCategory.status}</strong>
            </div>

            <button
              className="category-save-btn category-details-close"
              onClick={closeDetails}
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}