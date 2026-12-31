import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Plus,
  Search,
  Filter,
  Pencil,
  Eye,
  X,
  Upload,
  Image as ImageIcon,
  Package,
  FolderOpen,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Power,
  Trash2,
  Loader2,
} from "lucide-react";

import "../../styles/seller/seller-categories.css";
import {
  getSellerCategories,
  createCategory,
  updateCategory,
  deleteCategory,
  uploadCategoryImage,
} from "../../services/sellerService";
import { getApiErrorMessage } from "../../services/api";
import { SellerError, SellerLoading, SellerNotice } from "../../components/seller/SellerState";

const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];

const emptyForm = {
  name: "",
  description: "",
  status: "Active",
};

// API category -> the shape this page shows
const toViewCategory = (category) => ({
  id: category.id,
  code: category.slug,
  name: category.name,
  description: category.description || "",
  image: category.image_url || "",
  status: category.is_active ? "Active" : "Inactive",
  products: category.product_count || 0,
  sortOrder: category.sort_order ?? 0,
});

export default function SellerCategories() {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [showModal, setShowModal] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const fileInputRef = useRef(null);

  const closeNotice = useCallback(() => setNotice(null), []);

  const loadCategories = useCallback(async () => {
    const list = await getSellerCategories();
    setCategories((list || []).map(toViewCategory));
  }, []);

  const loadPage = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      await loadCategories();
    } catch (loadFailure) {
      setLoadError(getApiErrorMessage(loadFailure, "Unable to load categories."));
    } finally {
      setLoading(false);
    }
  }, [loadCategories]);

  useEffect(() => {
    loadPage();
  }, [loadPage]);

  const stats = useMemo(() => ({
    total: categories.length,
    active: categories.filter((item) => item.status === "Active").length,
    inactive: categories.filter((item) => item.status === "Inactive").length,
    empty: categories.filter((item) => item.products === 0).length,
  }), [categories]);

  const filteredCategories = useMemo(() => {
    const term = search.trim().toLowerCase();

    return categories.filter((category) => {
      const matchesSearch =
        !term ||
        category.name.toLowerCase().includes(term) ||
        category.code.toLowerCase().includes(term);

      const matchesStatus =
        statusFilter === "All" || category.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [categories, search, statusFilter]);

  const clearImage = () => {
    if (imagePreview.startsWith("blob:")) URL.revokeObjectURL(imagePreview);
    setImageFile(null);
    setImagePreview("");
  };

  const openAddModal = () => {
    setEditingCategory(null);
    setForm(emptyForm);
    clearImage();
    setError("");
    setShowModal(true);
  };

  const openEditModal = (category) => {
    setEditingCategory(category);
    setForm({
      name: category.name,
      description: category.description,
      status: category.status,
    });
    setImageFile(null);
    setImagePreview(category.image || "");
    setError("");
    setShowModal(true);
  };

  const closeModal = () => {
    if (saving) return;
    clearImage();
    setShowModal(false);
    setEditingCategory(null);
    setForm(emptyForm);
    setError("");
  };

  const handleImageChange = (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";

    if (!file) return;

    if (!IMAGE_TYPES.includes(file.type)) {
      setError("Please select a PNG, JPG or WEBP image.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError("Image size must be less than 5MB.");
      return;
    }

    if (imagePreview.startsWith("blob:")) URL.revokeObjectURL(imagePreview);
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
    setError("");
  };

  const handleSave = async (event) => {
    event.preventDefault();

    const name = form.name.trim();

    if (name.length < 2) {
      setError("Please enter a category name (at least 2 characters).");
      return;
    }

    const duplicate = categories.some(
      (category) =>
        category.name.toLowerCase() === name.toLowerCase() &&
        category.id !== editingCategory?.id
    );

    if (duplicate) {
      setError("A category with this name already exists.");
      return;
    }

    if (
      editingCategory &&
      form.status === "Inactive" &&
      editingCategory.status === "Active" &&
      editingCategory.products > 0
    ) {
      setError(
        `This category has ${editingCategory.products} product(s). Move them to another category before making it inactive.`
      );
      return;
    }

    const body = {
      name,
      description: form.description.trim(),
      isActive: form.status === "Active",
    };

    setSaving(true);
    setError("");

    let savedId = editingCategory?.id;

    try {
      if (editingCategory) {
        await updateCategory(editingCategory.id, body);
      } else {
        const created = await createCategory(body);
        savedId = created.id;
      }

      if (imageFile) {
        try {
          await uploadCategoryImage(savedId, imageFile);
        } catch (uploadError) {
          setNotice({
            type: "error",
            text: `Category saved, but the image could not be uploaded: ${getApiErrorMessage(uploadError)}`,
          });
        }
      } else if (editingCategory && editingCategory.image && !imagePreview) {
        await updateCategory(savedId, { imageUrl: "" });
      }

      setNotice((current) =>
        current?.type === "error"
          ? current
          : { type: "success", text: editingCategory ? "Category updated." : "Category created." }
      );

      clearImage();
      setShowModal(false);
      setEditingCategory(null);
      setForm(emptyForm);
      await loadCategories();
    } catch (saveError) {
      setError(getApiErrorMessage(saveError, "Unable to save the category."));
    } finally {
      setSaving(false);
    }
  };

  // Hides a category from the shop, or shows it again.
  const handleToggleStatus = async (category) => {
    const activate = category.status !== "Active";

    if (!activate && category.products > 0) {
      setNotice({
        type: "error",
        text: `"${category.name}" has ${category.products} product(s). Move them to another category first.`,
      });
      return;
    }

    if (!activate && !window.confirm(`Make "${category.name}" inactive? It will be hidden from the shop.`)) {
      return;
    }

    setBusyId(category.id);
    try {
      await updateCategory(category.id, { isActive: activate });
      setNotice({ type: "success", text: activate ? "Category activated." : "Category made inactive." });
      await loadCategories();
    } catch (toggleError) {
      setNotice({ type: "error", text: getApiErrorMessage(toggleError, "Unable to change the category status.") });
    } finally {
      setBusyId(null);
    }
  };

  // The server also refuses while archived products still use the category.
  const handleDelete = async (category) => {
    if (category.products > 0) {
      setNotice({
        type: "error",
        text: `"${category.name}" has ${category.products} product(s). Move them to another category before deleting it.`,
      });
      return;
    }

    if (!window.confirm(`Delete the category "${category.name}"? This cannot be undone.`)) return;

    setBusyId(category.id);
    try {
      await deleteCategory(category.id);
      setNotice({ type: "success", text: `Category "${category.name}" deleted.` });
      await loadCategories();
    } catch (deleteError) {
      setNotice({ type: "error", text: getApiErrorMessage(deleteError, "Unable to delete the category.") });
    } finally {
      setBusyId(null);
    }
  };

  const openDetails = (category) => {
    setSelectedCategory(category);
    setShowDetails(true);
  };

  const closeDetails = () => {
    setShowDetails(false);
    setSelectedCategory(null);
  };

  if (loading) {
    return (
      <div className="seller-categories-page">
        <SellerLoading label="Loading categories..." />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="seller-categories-page">
        <SellerError message={loadError} onRetry={loadPage} />
      </div>
    );
  }

  return (
    <div className="seller-categories-page">
      <SellerNotice notice={notice} onClose={closeNotice} />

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
              placeholder="Search category name or slug..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          <div className="category-filter">
            <Filter size={17} />
            <select
              aria-label="Filter by status"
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
                  <th>Slug</th>
                  <th>Products</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {filteredCategories.map((category) => (
                  <tr key={category.id} className={busyId === category.id ? "seller-busy" : ""}>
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
                      <span className="category-id">{category.code}</span>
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
                          className={category.status === "Active" ? "delete" : ""}
                          title={category.status === "Active" ? "Make inactive" : "Activate"}
                          onClick={() => handleToggleStatus(category)}
                        >
                          <Power size={17} />
                        </button>

                        <button
                          className="delete"
                          title="Delete category"
                          aria-label={`Delete ${category.name}`}
                          disabled={busyId === category.id}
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

              <button onClick={closeModal} disabled={saving} aria-label="Close">
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSave}>
              <label>Category Name *</label>
              <input
                type="text"
                maxLength={100}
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
                maxLength={1000}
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

              {imagePreview && (
                <button
                  type="button"
                  className="category-cancel-btn"
                  onClick={clearImage}
                >
                  Remove image
                </button>
              )}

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
                  disabled={saving}
                >
                  Cancel
                </button>

                <button type="submit" className="category-save-btn" disabled={saving}>
                  {saving && <Loader2 size={15} className="seller-spin" />}
                  {saving ? "Saving..." : editingCategory ? "Save Changes" : "Create Category"}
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
              <span>Slug</span>
              <strong>{selectedCategory.code}</strong>
            </div>

            <div className="category-detail-row">
              <span>Products (not archived)</span>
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