import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Package, Plus, Search, Edit, Trash2, X, Upload, CheckCircle,
  FileEdit, AlertCircle, ImagePlus, Star, ArrowUp, ArrowDown,
  RotateCcw, Image as ImageIcon, Loader2
} from "lucide-react";
import "../../styles/seller/seller-products.css";
import {
  getSellerProducts, createSellerProduct, updateSellerProduct,
  archiveSellerProduct, getMaterials, getSellerCategories,
  uploadProductImages, deleteProductImage, setPrimaryProductImage,
  reorderProductImages, adjustStock
} from "../../services/sellerService";
import { getApiErrorMessage } from "../../services/api";
import { formatRupees, fromPaise, toPaise } from "../../utils/sellerFormat";
import { SellerError, SellerLoading, SellerNotice } from "../../components/seller/SellerState";
import CustomizationEditor from "../../components/seller/CustomizationEditor";
import { MAX_TEXT_LENGTH, requiredFields } from "../../utils/customization";

// Product images: same limits as the upload API (JPG, PNG, WEBP up to 5 MB).
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const UPLOAD_BATCH = 5;

const COLOR_CODES = {
  white: "WHT", black: "BLK", red: "RED", blue: "BLU",
  green: "GRN", yellow: "YLW", orange: "ORG", purple: "PUR",
  grey: "GRY", gray: "GRY", natural: "NAT",
  transparent: "CLR", clear: "CLR", multiple: "MUL"
};

const KNOWN_MATERIAL_CODES = ["PLA", "PETG", "TPU", "PVA", "ABS", "ASA", "NYLON", "RESIN"];

const emptyForm = {
  name: "",
  productId: "",
  materialIds: [],
  categoryId: "",
  oldPrice: "",
  price: "",
  costPrice: "",
  stock: "",
  status: "Active",
  color: "",
  description: "",
  specifications: [{ label: "", value: "" }],
  warranty: { duration: "", coverage: "", terms: "" },
  customization: { enabled: false, fields: [] }
};

const makeId = () =>
  `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

function colorCode(color) {
  const normalized = (color || "").trim().toLowerCase();

  if (COLOR_CODES[normalized]) return COLOR_CODES[normalized];

  const letters = normalized.replace(/[^a-z]/g, "").toUpperCase();

  return (letters.slice(0, 3) || "MUL").padEnd(3, "X");
}

function materialCode(name) {
  const letters = String(name || "").toUpperCase().replace(/[^A-Z]/g, "");
  return KNOWN_MATERIAL_CODES.find((code) => letters.startsWith(code)) || "OTH";
}

// JP + Year + Material + Month + Colour + Date + running number
function generateProductId(materialName, color, products) {
  const now = new Date();

  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const date = String(now.getDate()).padStart(2, "0");

  const base = `JP${year}${materialCode(materialName)}${month}${colorCode(color)}${date}`;

  const used = products
    .map((product) => product.productId || "")
    .filter((value) => value.startsWith(base))
    .map((value) => Number(value.slice(base.length)))
    .filter(Number.isFinite);

  const next = String(Math.max(0, ...used) + 1).padStart(2, "0");

  return `${base}${next}`;
}

function displayStatus(status, stock) {
  if (status === "archived") return "Archived";
  if (status === "draft") return "Draft";
  return Number(stock) === 0 ? "Out of Stock" : "Active";
}

// API product -> the shape this page works with
function toViewProduct(product) {
  const price = product.sale_price_paise ?? product.base_price_paise;
  const oldPrice = product.sale_price_paise != null ? product.base_price_paise : null;
  const stock = product.inventory?.quantity_on_hand ?? 0;
  const materials = (product.product_materials || [])
    .filter((item) => item.materials)
    .map((item) => ({ id: item.material_id, name: item.materials.name }));

  const media = (product.product_images || []).map((image) => ({
    id: image.id,
    serverId: image.id,
    type: "image",
    src: image.image_url,
    name: image.alt_text || "Product image",
    isPrimary: Boolean(image.is_primary)
  }));

  if (media.length && !media.some((item) => item.isPrimary)) {
    media[0].isPrimary = true;
  }

  return {
    id: product.id,
    productId: product.sku,
    name: product.name,
    categoryId: product.category_id,
    category: product.categories?.name || "Uncategorised",
    materials,
    material: materials.map((item) => item.name).join(", "),
    price: fromPaise(price),
    oldPrice: oldPrice != null ? fromPaise(oldPrice) : null,
    costPrice: product.cost_price_paise != null ? fromPaise(product.cost_price_paise) : "",
    stock,
    reserved: product.inventory?.quantity_reserved ?? 0,
    rawStatus: product.status,
    status: displayStatus(product.status, stock),
    color: product.color || "",
    description: product.description || "",
    specifications: Array.isArray(product.specifications) ? product.specifications : [],
    customization: {
      enabled: requiredFields(product).length > 0,
      fields: Array.isArray(product.customization_fields) ? product.customization_fields : []
    },
    warranty: product.warranty && typeof product.warranty === "object" ? product.warranty : {},
    media,
    image: media.find((item) => item.isPrimary)?.src || ""
  };
}

function checkImageFile(file) {
  if (!IMAGE_TYPES.includes(file.type)) {
    return `${file.name}: only JPG, PNG and WEBP images are supported.`;
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return `${file.name} is larger than 5 MB.`;
  }
  return "";
}

// Makes the saved images match `items`: deletes removed ones, uploads new
// ones, then saves the order and the primary image.
async function syncProductImages(productId, originalMedia, items) {
  const keptIds = new Set(items.map((item) => item.serverId).filter(Boolean));

  for (const original of originalMedia) {
    if (!keptIds.has(original.serverId)) {
      await deleteProductImage(productId, original.serverId);
    }
  }

  const localItems = items.filter((item) => !item.serverId && item.file);
  const newIds = {};

  for (let start = 0; start < localItems.length; start += UPLOAD_BATCH) {
    const batch = localItems.slice(start, start + UPLOAD_BATCH);
    const saved = await uploadProductImages(productId, batch.map((item) => item.file));
    batch.forEach((item, index) => {
      if (saved?.[index]?.id) newIds[item.id] = saved[index].id;
    });
  }

  const finalIds = items
    .map((item) => item.serverId || newIds[item.id])
    .filter(Boolean);

  if (finalIds.length > 1) {
    await reorderProductImages(productId, finalIds);
  }

  const primary = items.find((item) => item.isPrimary) || items[0];
  const primaryId = primary ? primary.serverId || newIds[primary.id] : null;
  const originalPrimary = originalMedia.find((item) => item.isPrimary)?.serverId;

  if (primaryId && primaryId !== originalPrimary) {
    await setPrimaryProductImage(productId, primaryId);
  }
}

const SellerProducts = () => {
  const [products, setProducts] = useState([]);
  const [materials, setMaterials] = useState([]);
  const [categories, setCategories] = useState([]);
  const [detailColumnsReady, setDetailColumnsReady] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState(null);

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [media, setMedia] = useState([]);
  const [formError, setFormError] = useState("");
  const [mediaError, setMediaError] = useState("");
  const [saving, setSaving] = useState(false);

  const [mediaProduct, setMediaProduct] = useState(null);
  const [mediaDraft, setMediaDraft] = useState([]);
  const [mediaDraftError, setMediaDraftError] = useState("");
  const [savingMedia, setSavingMedia] = useState(false);

  const [busyId, setBusyId] = useState(null);

  const [selectedProduct, setSelectedProduct] = useState(null);
  const [previewTab, setPreviewTab] = useState("Description");
  const [previewMediaIndex, setPreviewMediaIndex] = useState(0);

  const mediaInputRef = useRef(null);
  const editMediaInputRef = useRef(null);

  const closeNotice = useCallback(() => setNotice(null), []);

  const loadProducts = useCallback(async () => {
    const list = await getSellerProducts();
    setDetailColumnsReady(!list.length || "specifications" in list[0]);
    setProducts(list.map(toViewProduct));
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setLoadError("");

    try {
      const [, materialList, categoryList] = await Promise.all([
        loadProducts(),
        getMaterials(),
        getSellerCategories()
      ]);

      setMaterials((materialList || []).filter((item) => item.is_active !== false));
      setCategories(categoryList || []);
    } catch (error) {
      setLoadError(getApiErrorMessage(error, "Unable to load your products."));
    } finally {
      setLoading(false);
    }
  }, [loadProducts]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const liveProducts = products.filter((p) => p.rawStatus !== "archived");
  const totalProducts = liveProducts.length;
  const activeProducts = liveProducts.filter((p) => p.status === "Active").length;
  const draftProducts = liveProducts.filter((p) => p.status === "Draft").length;
  const outOfStock = liveProducts.filter((p) => p.rawStatus === "active" && Number(p.stock) === 0).length;

  const filteredProducts = useMemo(() => {
    const term = search.trim().toLowerCase();

    return products.filter((product) => {
      const matchesSearch =
        !term ||
        product.name.toLowerCase().includes(term) ||
        (product.productId || "").toLowerCase().includes(term);

      const matchesCategory =
        categoryFilter === "All" || product.categoryId === categoryFilter;

      const matchesStatus =
        statusFilter === "All"
          ? product.rawStatus !== "archived"
          : product.status === statusFilter;

      return matchesSearch && matchesCategory && matchesStatus;
    });
  }, [products, search, categoryFilter, statusFilter]);

  const categoryOptions = (currentId) =>
    categories.filter((category) => category.is_active || category.id === currentId);

  const revokeNewMedia = (items) => {
    items.forEach((item) => {
      if (item.isLocal && item.src?.startsWith("blob:")) {
        URL.revokeObjectURL(item.src);
      }
    });
  };

  const openAddModal = () => {
    setEditingId(null);
    setForm({
      ...emptyForm,
      categoryId: categoryOptions()[0]?.id || "",
      specifications: [{ label: "", value: "" }],
      warranty: { ...emptyForm.warranty }
    });
    setMedia([]);
    setFormError("");
    setMediaError("");
    setShowModal(true);
  };

  const openEditModal = (product) => {
    setEditingId(product.id);

    setForm({
      ...emptyForm,
      name: product.name,
      productId: product.productId,
      materialIds: product.materials.map((item) => item.id),
      categoryId: product.categoryId,
      oldPrice: product.oldPrice ?? "",
      price: product.price,
      costPrice: product.costPrice,
      stock: product.stock,
      status: product.rawStatus === "draft" ? "Draft" : product.rawStatus === "archived" ? "Archived" : "Active",
      color: product.color,
      description: product.description,
      specifications: product.specifications?.length
        ? product.specifications.map((item) => ({ ...item }))
        : [{ label: "", value: "" }],
      warranty: {
        ...emptyForm.warranty,
        ...(product.warranty || {})
      },
      customization: product.customization
    });

    setMedia(product.media.map((item) => ({ ...item })));
    setFormError("");
    setMediaError("");
    setShowModal(true);
  };

  const closeModal = () => {
    if (saving) return;
    revokeNewMedia(media);
    setShowModal(false);
    setEditingId(null);
    setForm(emptyForm);
    setMedia([]);
    setFormError("");
    setMediaError("");
  };

  const handleChange = (event) => {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value
    }));
  };

  const toggleMaterial = (materialId) => {
    setForm((previous) => ({
      ...previous,
      materialIds: previous.materialIds.includes(materialId)
        ? previous.materialIds.filter((id) => id !== materialId)
        : [...previous.materialIds, materialId]
    }));
  };

  const handleWarrantyChange = (event) => {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      warranty: {
        ...previous.warranty,
        [name]: value
      }
    }));
  };

  const updateSpecification = (index, field, value) => {
    setForm((previous) => ({
      ...previous,
      specifications: previous.specifications.map((item, i) =>
        i === index ? { ...item, [field]: value } : item
      )
    }));
  };

  const addSpecification = () => {
    setForm((previous) => ({
      ...previous,
      specifications: [
        ...previous.specifications,
        { label: "", value: "" }
      ]
    }));
  };

  const removeSpecification = (index) => {
    setForm((previous) => ({
      ...previous,
      specifications: previous.specifications.filter(
        (_, i) => i !== index
      )
    }));
  };

  // ---------- media list helpers (shared by the form and the media manager)

  const withPrimary = (items) => {
    if (items.length && !items.some((item) => item.isPrimary)) {
      return items.map((item, index) => ({ ...item, isPrimary: index === 0 }));
    }
    return items;
  };

  const addFiles = (files, setter, errorSetter) => {
    const selected = Array.from(files || []);
    if (!selected.length) return;

    const additions = [];
    let problem = "";

    for (const file of selected) {
      const error = checkImageFile(file);
      if (error) {
        problem = error;
        continue;
      }

      additions.push({
        id: makeId(),
        type: "image",
        src: URL.createObjectURL(file),
        file,
        name: file.name,
        isPrimary: false,
        isLocal: true
      });
    }

    if (additions.length) {
      setter((previous) => withPrimary([...previous, ...additions]));
    }
    errorSetter(problem);
  };

  const removeFrom = (setter) => (mediaId) => {
    setter((previous) => {
      const item = previous.find((entry) => entry.id === mediaId);
      if (item?.isLocal && item.src?.startsWith("blob:")) {
        URL.revokeObjectURL(item.src);
      }
      return withPrimary(
        previous
          .filter((entry) => entry.id !== mediaId)
          .map((entry) => ({ ...entry, isPrimary: item?.isPrimary ? false : entry.isPrimary }))
      );
    });
  };

  const makePrimaryIn = (setter) => (mediaId) => {
    setter((previous) =>
      previous.map((item) => ({ ...item, isPrimary: item.id === mediaId }))
    );
  };

  const moveIn = (setter) => (index, direction) => {
    setter((previous) => {
      const next = [...previous];
      const target = index + direction;

      if (target < 0 || target >= next.length) return previous;

      [next[index], next[target]] = [next[target], next[index]];

      return next;
    });
  };

  // Replacing an image uploads the new file and removes the old one on save.
  const replaceIn = (setter, errorSetter) => (mediaId, file) => {
    if (!file) return;

    const error = checkImageFile(file);
    if (error) {
      errorSetter(error);
      return;
    }

    setter((previous) =>
      previous.map((item) => {
        if (item.id !== mediaId) return item;

        if (item.isLocal && item.src?.startsWith("blob:")) {
          URL.revokeObjectURL(item.src);
        }

        return {
          ...item,
          serverId: null,
          src: URL.createObjectURL(file),
          file,
          name: file.name,
          isLocal: true
        };
      })
    );

    errorSetter("");
  };

  const handleMediaUpload = (event) => {
    addFiles(event.target.files, setMedia, setMediaError);
    event.target.value = "";
  };

  const removeMedia = removeFrom(setMedia);
  const setPrimaryImage = makePrimaryIn(setMedia);
  const moveMedia = moveIn(setMedia);
  const replaceMedia = replaceIn(setMedia, setMediaError);

  // ---------- save product

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFormError("");

    const name = form.name.trim();

    if (name.length < 2) {
      setFormError("Product name must be at least 2 characters.");
      return;
    }

    if (!form.categoryId) {
      setFormError("Select a category. Create one on the Categories page if the list is empty.");
      return;
    }

    if (!form.color.trim()) {
      setFormError("Enter the product colour.");
      return;
    }

    const price = Number(form.price);
    if (form.price === "" || !Number.isFinite(price) || price <= 0) {
      setFormError("Enter a valid selling price above ₹0.");
      return;
    }

    const oldPrice = form.oldPrice === "" ? null : Number(form.oldPrice);
    if (oldPrice !== null && (!Number.isFinite(oldPrice) || oldPrice < 0)) {
      setFormError("Enter a valid old price or leave it blank.");
      return;
    }

    if (oldPrice !== null && oldPrice < price) {
      setFormError("Old price should be equal to or higher than the selling price.");
      return;
    }

    if (form.costPrice !== "" && (!Number.isFinite(Number(form.costPrice)) || Number(form.costPrice) < 0)) {
      setFormError("Enter a valid cost price or leave it blank.");
      return;
    }

    const stock = Number(form.stock);
    if (form.stock === "" || !Number.isInteger(stock) || stock < 0) {
      setFormError("Enter a valid stock quantity (a whole number).");
      return;
    }

    const cleanSpecifications = form.specifications
      .map((item) => ({
        label: String(item.label || "").trim(),
        value: String(item.value || "").trim()
      }))
      .filter((item) => item.label && item.value);

    const customFields = form.customization.fields.map((field) => ({
      id: field.id,
      type: field.type,
      label: field.label.trim(),
      help: (field.help || "").trim(),
      ...(field.type === "text" ? { maxLength: Number(field.maxLength ?? 100) } : {})
    }));

    if (form.customization.enabled) {
      if (customFields.some((field) => !field.label)) {
        setFormError("Customisation: say what to ask the customer for in every input.");
        return;
      }

      if (customFields.some((field) => field.type === "text" &&
        !(Number.isInteger(field.maxLength) && field.maxLength >= 1 && field.maxLength <= MAX_TEXT_LENGTH))) {
        setFormError(`Customisation: the character limit must be between 1 and ${MAX_TEXT_LENGTH}.`);
        return;
      }
    }

    // A higher old price becomes the base price, the selling price the sale price.
    const hasDiscount = oldPrice !== null && oldPrice > price;

    const payload = {
      name,
      categoryId: form.categoryId,
      basePricePaise: toPaise(hasDiscount ? oldPrice : price),
      salePricePaise: hasDiscount ? toPaise(price) : null,
      status: { Draft: "draft", Archived: "archived" }[form.status] || "active",
      color: form.color.trim(),
      description: form.description.trim(),
      specifications: cleanSpecifications,
      warranty: {
        duration: form.warranty.duration.trim(),
        coverage: form.warranty.coverage.trim(),
        terms: form.warranty.terms.trim()
      },
      materialIds: form.materialIds,
      isCustomizable: form.customization.enabled
    };

    // Switched off: the saved list stays, ready to be switched on again.
    if (form.customization.enabled) payload.customizationFields = customFields;

    if (form.costPrice !== "") {
      payload.costPricePaise = toPaise(form.costPrice);
    } else if (editingId) {
      payload.costPricePaise = null;
    }

    setSaving(true);

    const existing = editingId ? products.find((item) => item.id === editingId) : null;
    let productId = editingId;
    let step = "save the product";

    try {
      if (editingId) {
        await updateSellerProduct(editingId, payload);
      } else {
        const materialName = materials.find((item) => item.id === form.materialIds[0])?.name;
        const created = await createSellerProduct({
          ...payload,
          sku: generateProductId(materialName, form.color, products)
        });
        productId = created.id;
      }

      step = "save the product images";
      await syncProductImages(productId, existing?.media || [], media);

      if (stock !== Number(existing?.stock ?? 0)) {
        step = "update the stock";
        await adjustStock(productId, {
          mode: "set",
          quantity: stock,
          reason: editingId ? "Updated from product form" : "Opening stock"
        });
      }

      revokeNewMedia(media);
      setShowModal(false);
      setEditingId(null);
      setForm(emptyForm);
      setMedia([]);
      setNotice({ type: "success", text: editingId ? "Product updated." : "Product added." });
      await loadProducts();
    } catch (error) {
      const message = getApiErrorMessage(error, `Unable to ${step}.`);

      if (productId && step !== "save the product") {
        // The product itself was saved; show the problem and keep the list current.
        setNotice({ type: "error", text: `Product saved, but we could not ${step}: ${message}` });
        revokeNewMedia(media);
        setShowModal(false);
        setEditingId(null);
        setMedia([]);
        await loadProducts().catch(() => {});
      } else {
        setFormError(message);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async (product) => {
    if (!window.confirm(`Archive "${product.name}"? It will be hidden from the shop. You can restore it later.`)) {
      return;
    }

    setBusyId(product.id);
    try {
      await archiveSellerProduct(product.id);
      setNotice({ type: "success", text: "Product archived." });
      await loadProducts();
    } catch (error) {
      setNotice({ type: "error", text: getApiErrorMessage(error, "Unable to archive the product.") });
    } finally {
      setBusyId(null);
    }
  };

  const handleRestore = async (product) => {
    setBusyId(product.id);
    try {
      await updateSellerProduct(product.id, { status: "draft" });
      setNotice({ type: "success", text: "Product restored as a draft. Publish it by setting the status to Active." });
      await loadProducts();
    } catch (error) {
      setNotice({ type: "error", text: getApiErrorMessage(error, "Unable to restore the product.") });
    } finally {
      setBusyId(null);
    }
  };

  const getStatusClass = (status) => {
    if (status === "Active") return "active";
    if (status === "Draft" || status === "Archived") return "draft";
    return "out-of-stock";
  };

  const openProductPreview = (product) => {
    setSelectedProduct(product);
    setPreviewTab("Description");
    setPreviewMediaIndex(0);
  };

  const closeProductPreview = () => {
    setSelectedProduct(null);
  };

  // ---------- media manager (edits images of a saved product)

  const openMediaManager = (product) => {
    setMediaProduct(product);
    setMediaDraft(product.media.map((item) => ({ ...item })));
    setMediaDraftError("");
  };

  const closeMediaManager = () => {
    if (savingMedia) return;
    revokeNewMedia(mediaDraft);
    setMediaProduct(null);
    setMediaDraft([]);
    setMediaDraftError("");
  };

  const handleMediaManagerUpload = (event) => {
    addFiles(event.target.files, setMediaDraft, setMediaDraftError);
    event.target.value = "";
  };

  const removeManagerMedia = removeFrom(setMediaDraft);
  const setManagerPrimary = makePrimaryIn(setMediaDraft);
  const moveManagerMedia = moveIn(setMediaDraft);
  const replaceManagerMedia = replaceIn(setMediaDraft, setMediaDraftError);

  const saveMediaManager = async () => {
    setSavingMedia(true);
    setMediaDraftError("");

    try {
      await syncProductImages(mediaProduct.id, mediaProduct.media, mediaDraft);
      revokeNewMedia(mediaDraft);
      setMediaProduct(null);
      setMediaDraft([]);
      setNotice({ type: "success", text: "Product images saved." });
      await loadProducts();
    } catch (error) {
      setMediaDraftError(getApiErrorMessage(error, "Unable to save the images."));
      await loadProducts().catch(() => {});
    } finally {
      setSavingMedia(false);
    }
  };

  const renderMediaGrid = (items, { onPrimary, onMove, onReplace, onRemove }) => (
    <div className="media-manager-grid">
      {items.map((item, index) => (
        <div className="media-manager-item" key={item.id}>
          <div className="media-preview">
            <img src={item.src} alt={item.name || "Product image"} />

            {item.isPrimary && (
              <span className="primary-media-badge">
                <Star size={12} fill="currentColor" />
                Primary
              </span>
            )}
          </div>

          <div className="media-item-name" title={item.name}>
            {item.isLocal ? "New · " : ""}{item.name || `Image ${index + 1}`}
          </div>

          <div className="media-item-actions">
            <button
              type="button"
              onClick={() => onPrimary(item.id)}
              title="Set primary image"
            >
              <Star size={14} />
            </button>

            <button
              type="button"
              onClick={() => onMove(index, -1)}
              disabled={index === 0}
              title="Move up"
            >
              <ArrowUp size={14} />
            </button>

            <button
              type="button"
              onClick={() => onMove(index, 1)}
              disabled={index === items.length - 1}
              title="Move down"
            >
              <ArrowDown size={14} />
            </button>

            <label className="media-replace-btn" title="Replace image">
              <RotateCcw size={14} />
              <input
                type="file"
                accept={IMAGE_TYPES.join(",")}
                hidden
                onChange={(event) => {
                  onReplace(item.id, event.target.files?.[0]);
                  event.target.value = "";
                }}
              />
            </label>

            <button
              type="button"
              className="media-remove-btn"
              onClick={() => onRemove(item.id)}
              title="Remove image"
            >
              <Trash2 size={14} />
            </button>
          </div>
        </div>
      ))}
    </div>
  );

  if (loading) {
    return (
      <div className="seller-products">
        <SellerLoading label="Loading your products..." />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="seller-products">
        <SellerError message={loadError} onRetry={loadAll} />
      </div>
    );
  }

  return (
    <div className="seller-products">
      <SellerNotice notice={notice} onClose={closeNotice} />

      <section className="products-page-header">
        <div>
          <h2>My Products</h2>
          <p>Manage your products, pricing, images and availability.</p>
        </div>

        <button className="add-product-btn" onClick={openAddModal}>
          <Plus size={18} />
          Add New Product
        </button>
      </section>

      {!detailColumnsReady && (
        <p className="seller-inline-note warning">
          Colour, cost price, specifications and warranty are not saved yet:
          the database update for them (migration 033) has not been applied.
          Everything else saves normally.
        </p>
      )}

      <section className="product-stats-grid">
        <div className="product-stat-card">
          <div className="product-stat-icon purple">
            <Package size={21} />
          </div>
          <div>
            <span>Total Products</span>
            <h3>{totalProducts}</h3>
          </div>
        </div>

        <div className="product-stat-card">
          <div className="product-stat-icon green">
            <CheckCircle size={21} />
          </div>
          <div>
            <span>Active Products</span>
            <h3>{activeProducts}</h3>
          </div>
        </div>

        <div className="product-stat-card">
          <div className="product-stat-icon orange">
            <FileEdit size={21} />
          </div>
          <div>
            <span>Draft Products</span>
            <h3>{draftProducts}</h3>
          </div>
        </div>

        <div className="product-stat-card">
          <div className="product-stat-icon pink">
            <AlertCircle size={21} />
          </div>
          <div>
            <span>Out of Stock</span>
            <h3>{outOfStock}</h3>
          </div>
        </div>
      </section>

      <section className="products-management-card">
        <div className="products-management-header">
          <div>
            <h3>Product Catalogue</h3>
            <p>
              Showing {filteredProducts.length} of{" "}
              {statusFilter === "Archived" ? products.length - totalProducts : totalProducts}{" "}
              {statusFilter === "Archived" ? "archived " : ""}products
              {statusFilter !== "Archived" && products.length > totalProducts && (
                <> ({products.length - totalProducts} archived hidden)</>
              )}
            </p>
          </div>
        </div>

        <div className="products-toolbar">
          <div className="products-search">
            <Search size={18} />
            <input
              type="search"
              placeholder="Search product name or Product ID..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(event) => setCategoryFilter(event.target.value)}
            className="product-filter"
          >
            <option value="All">All Categories</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            className="product-filter"
          >
            <option value="All">All (not archived)</option>
            <option value="Active">Active</option>
            <option value="Draft">Draft</option>
            <option value="Out of Stock">Out of Stock</option>
            <option value="Archived">Archived</option>
          </select>
        </div>

        <div className="products-table-wrapper">
          <table className="seller-products-table">
            <thead>
              <tr>
                <th>Product</th>
                <th>Category</th>
                <th>Images</th>
                <th>Price</th>
                <th>Stock</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {filteredProducts.map((product) => {
                const archived = product.rawStatus === "archived";

                return (
                  <tr key={product.id} className={busyId === product.id ? "seller-busy" : ""}>
                    <td>
                      <button
                        type="button"
                        className="product-open-trigger"
                        onClick={() => openProductPreview(product)}
                      >
                        <span className="product-thumbnail">
                          {product.image ? (
                            <img src={product.image} alt={product.name} />
                          ) : (
                            <Package size={24} />
                          )}
                        </span>

                        <span className="product-trigger-copy">
                          <strong>{product.name}</strong>
                          <small>{product.productId}</small>
                        </span>
                      </button>
                    </td>

                    <td>
                      <span className="product-category-tag">
                        {product.category}
                      </span>
                    </td>

                    <td>
                      <button
                        type="button"
                        className="manage-media-btn"
                        onClick={() => openMediaManager(product)}
                      >
                        <ImageIcon size={15} />
                        Manage
                        <span>{product.media.length} img</span>
                      </button>
                    </td>

                    <td className="product-price">
                      <strong>
                        ₹{Number(product.price).toLocaleString("en-IN")}
                      </strong>

                      {product.oldPrice != null &&
                        Number(product.oldPrice) > Number(product.price) && (
                          <del>
                            ₹{Number(product.oldPrice).toLocaleString("en-IN")}
                          </del>
                        )}
                    </td>

                    <td>
                      <span
                        className={`product-stock ${
                          product.stock === 0
                            ? "empty"
                            : product.stock <= 10
                            ? "low"
                            : ""
                        }`}
                      >
                        {product.stock}
                      </span>
                    </td>

                    <td>
                      <span
                        className={`product-status ${getStatusClass(
                          product.status
                        )}`}
                      >
                        {product.status}
                      </span>
                    </td>

                    <td>
                      <div className="product-actions">
                        <button
                          className="product-action edit"
                          title="Edit product"
                          onClick={() => openEditModal(product)}
                        >
                          <Edit size={16} />
                        </button>

                        {archived ? (
                          <button
                            className="product-action edit"
                            title="Restore product"
                            onClick={() => handleRestore(product)}
                          >
                            <RotateCcw size={16} />
                          </button>
                        ) : (
                          <button
                            className="product-action delete"
                            title="Archive product"
                            onClick={() => handleArchive(product)}
                          >
                            <Trash2 size={16} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}

              {filteredProducts.length === 0 && (
                <tr>
                  <td colSpan="7">
                    <div className="products-empty-state">
                      <Package size={38} />
                      <h3>No Products Found</h3>
                      <p>
                        {products.length
                          ? "Try changing your search or filters."
                          : "Add your first product to get started."}
                      </p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {selectedProduct && (() => {
        const product = selectedProduct;
        const gallery = product.media;
        const activeMedia = gallery[previewMediaIndex] || gallery[0] || null;

        const discount =
          product.oldPrice && product.oldPrice > product.price
            ? Math.round(
                ((product.oldPrice - product.price) / product.oldPrice) * 100
              )
            : 0;

        return (
          <div
            className="product-modal-overlay product-preview-overlay"
            onClick={(event) => {
              if (event.target === event.currentTarget) {
                closeProductPreview();
              }
            }}
          >
            <article className="product-preview-modal">
              <header className="product-preview-header">
                <div>
                  <span>PRODUCT PREVIEW</span>
                  <h2>{product.name}</h2>
                  <small>{product.productId}</small>
                </div>

                <button
                  type="button"
                  className="product-modal-close"
                  onClick={closeProductPreview}
                  aria-label="Close product preview"
                >
                  <X size={21} />
                </button>
              </header>

              <div className="product-preview-content">
                <section className="preview-gallery-column">
                  <div className="preview-main-media">
                    {activeMedia?.src ? (
                      <img src={activeMedia.src} alt={product.name} />
                    ) : (
                      <div className="preview-no-image">
                        <Package size={54} />
                        <span>Product image not added</span>
                      </div>
                    )}
                  </div>

                  {gallery.length > 0 && (
                    <div className="preview-thumbnails">
                      {gallery.map((item, index) => (
                        <button
                          type="button"
                          key={item.id}
                          className={
                            previewMediaIndex === index ? "active" : ""
                          }
                          onClick={() => setPreviewMediaIndex(index)}
                        >
                          <img
                            src={item.src}
                            alt={`${product.name} ${index + 1}`}
                          />
                        </button>
                      ))}
                    </div>
                  )}
                </section>

                <section className="preview-product-info">
                  <span className="product-category-tag">
                    {product.category}
                  </span>

                  <h1>{product.name}</h1>

                  <div className="preview-price-row">
                    <strong>
                      ₹{Number(product.price).toLocaleString("en-IN")}
                    </strong>

                    {product.oldPrice > product.price && (
                      <del>
                        ₹{Number(product.oldPrice).toLocaleString("en-IN")}
                      </del>
                    )}

                    {discount > 0 && <span>{discount}% OFF</span>}
                  </div>

                  <p className="preview-product-id">
                    Product ID: {product.productId}
                  </p>

                  <div
                    className={`preview-stock ${
                      product.stock > 0 ? "available" : "unavailable"
                    }`}
                  >
                    <span />
                    {product.stock > 0
                      ? `In Stock (${product.stock} available)`
                      : "Out of Stock"}
                  </div>

                  <div className="preview-attributes">
                    <div>
                      <span>Material</span>
                      <strong>{product.material || "—"}</strong>
                    </div>

                    <div>
                      <span>Colour</span>
                      <strong>{product.color || "—"}</strong>
                    </div>

                    {product.costPrice !== "" && (
                      <div>
                        <span>Cost Price</span>
                        <strong>{formatRupees(toPaise(product.costPrice))}</strong>
                      </div>
                    )}
                  </div>
                </section>
              </div>

              <section className="preview-details-section">
                <nav className="preview-tabs">
                  {["Description", "Specification", "Warranty"].map((tab) => (
                    <button
                      type="button"
                      key={tab}
                      className={previewTab === tab ? "active" : ""}
                      onClick={() => setPreviewTab(tab)}
                    >
                      {tab}
                    </button>
                  ))}
                </nav>

                <div className="preview-tab-content">
                  {previewTab === "Description" && (
                    <>
                      <h3>About this Product</h3>
                      <p>
                        {product.description ||
                          "No description has been added yet."}
                      </p>
                    </>
                  )}

                  {previewTab === "Specification" && (
                    <>
                      <h3>Technical Specifications</h3>

                      {product.specifications?.length ? (
                        <div className="preview-spec-list">
                          {product.specifications.map((spec, index) => (
                            <div key={`${spec.label}-${index}`}>
                              <span>{spec.label}</span>
                              <strong>{spec.value}</strong>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p>Specifications will be updated soon.</p>
                      )}
                    </>
                  )}

                  {previewTab === "Warranty" && (
                    <>
                      <h3>Warranty Information</h3>

                      <div className="preview-warranty-highlight">
                        <strong>
                          {product.warranty?.duration || "Not specified"}
                        </strong>
                        <span>Warranty period</span>
                      </div>

                      <p>
                        <strong>Coverage:</strong>{" "}
                        {product.warranty?.coverage || "Not specified"}
                      </p>

                      <p>
                        {product.warranty?.terms ||
                          "Contact us for warranty details."}
                      </p>
                    </>
                  )}
                </div>
              </section>

              <footer className="product-preview-footer">
                <span>Seller product details preview</span>

                <button
                  type="button"
                  className="product-save-btn"
                  onClick={() => {
                    closeProductPreview();
                    openEditModal(product);
                  }}
                >
                  <Edit size={15} />
                  Edit Product
                </button>
              </footer>
            </article>
          </div>
        );
      })()}

      {showModal && (
        <div
          className="product-modal-overlay"
          onClick={(event) => {
            if (event.target === event.currentTarget) closeModal();
          }}
        >
          <div className="product-modal product-modal-wide">
            <div className="product-modal-header">
              <div>
                <h2>{editingId ? "Edit Product" : "Add New Product"}</h2>
                <p>Enter product details, images, specifications and warranty.</p>
              </div>

              <button
                className="product-modal-close"
                onClick={closeModal}
                aria-label="Close modal"
                disabled={saving}
              >
                <X size={21} />
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className={`product-modal-body ${saving ? "seller-busy" : ""}`}>
                <section className="product-form-section">
                  <div className="product-section-heading">
                    <span>01</span>
                    <div>
                      <h3>Basic Information</h3>
                      <p>Product identity and category details</p>
                    </div>
                  </div>

                  <div className="product-form-grid">
                    <div className="product-form-group full">
                      <label>Product Name *</label>
                      <input
                        name="name"
                        value={form.name}
                        onChange={handleChange}
                        placeholder="Enter product name"
                        maxLength={150}
                        required
                      />
                    </div>

                    <div className="product-form-group full">
                      <label>Product ID</label>
                      <div className="generated-id-field">
                        <input
                          value={
                            editingId
                              ? form.productId
                              : form.name && form.color
                              ? "Generated automatically when saved"
                              : "Select material and enter colour"
                          }
                          readOnly
                        />
                        <span>
                          <CheckCircle size={14} />
                          Auto-generated
                        </span>
                      </div>

                      <small className="field-hint">
                        Format: JP + Year + Material + Month + Colour + Date +
                        Unique ID. Product ID cannot be edited.
                      </small>
                    </div>

                    <div className="product-form-group full">
                      <label>Materials</label>
                      {materials.length ? (
                        <div className="seller-check-list">
                          {materials.map((material) => {
                            const checked = form.materialIds.includes(material.id);
                            return (
                              <label
                                key={material.id}
                                className={`seller-check-chip ${checked ? "selected" : ""}`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleMaterial(material.id)}
                                />
                                {material.name}
                              </label>
                            );
                          })}
                        </div>
                      ) : (
                        <small className="field-hint">No materials have been set up yet.</small>
                      )}
                      <small className="field-hint">
                        The first selected material is used in the Product ID.
                      </small>
                    </div>

                    <div className="product-form-group">
                      <label>Category *</label>
                      <select
                        name="categoryId"
                        value={form.categoryId}
                        onChange={handleChange}
                        required
                      >
                        <option value="" disabled>
                          {categories.length ? "Select a category" : "No categories yet"}
                        </option>
                        {categoryOptions(form.categoryId).map((category) => (
                          <option key={category.id} value={category.id}>
                            {category.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="product-form-group">
                      <label>Product Colour *</label>
                      <input
                        name="color"
                        value={form.color}
                        onChange={handleChange}
                        placeholder="Example: White"
                        maxLength={50}
                        required
                      />
                    </div>

                    <div className="product-form-group">
                      <label>Stock Quantity *</label>
                      <input
                        type="number"
                        name="stock"
                        min="0"
                        step="1"
                        value={form.stock}
                        onChange={handleChange}
                        placeholder="Enter quantity"
                        required
                      />
                    </div>

                    <div className="product-form-group">
                      <label>Status</label>
                      <select
                        name="status"
                        value={form.status}
                        onChange={handleChange}
                      >
                        <option value="Active">Active (visible in shop)</option>
                        <option value="Draft">Draft (hidden)</option>
                        {form.status === "Archived" && (
                          <option value="Archived">Archived</option>
                        )}
                      </select>
                    </div>
                  </div>
                </section>

                <section className="product-form-section">
                  <div className="product-section-heading">
                    <span>02</span>
                    <div>
                      <h3>Pricing</h3>
                      <p>Set the original price, selling price and your cost</p>
                    </div>
                  </div>

                  <div className="product-form-grid">
                    <div className="product-form-group">
                      <label>Old Price (₹)</label>
                      <input
                        type="number"
                        name="oldPrice"
                        min="0"
                        step="0.01"
                        value={form.oldPrice}
                        onChange={handleChange}
                        placeholder="Example: 1200"
                      />
                      <small className="field-hint">
                        Shown crossed out on the product page
                      </small>
                    </div>

                    <div className="product-form-group">
                      <label>New Selling Price (₹) *</label>
                      <input
                        type="number"
                        name="price"
                        min="0.01"
                        step="0.01"
                        value={form.price}
                        onChange={handleChange}
                        placeholder="Example: 999"
                        required
                      />
                    </div>

                    <div className="product-form-group">
                      <label>Cost Price (₹)</label>
                      <input
                        type="number"
                        name="costPrice"
                        min="0"
                        step="0.01"
                        value={form.costPrice}
                        onChange={handleChange}
                        placeholder="Example: 600"
                      />
                      <small className="field-hint">
                        Private. Used for profit in Sales &amp; Analytics.
                      </small>
                    </div>
                  </div>

                  {form.oldPrice !== "" &&
                    form.price !== "" &&
                    Number(form.oldPrice) > Number(form.price) && (
                      <div className="price-preview">
                        <span>Customer price preview</span>
                        <strong>
                          ₹{Number(form.price).toLocaleString("en-IN")}
                        </strong>
                        <del>
                          ₹{Number(form.oldPrice).toLocaleString("en-IN")}
                        </del>
                      </div>
                    )}
                </section>

                <section className="product-form-section">
                  <div className="product-section-heading">
                    <span>03</span>
                    <div>
                      <h3>Product Images</h3>
                      <p>Add product images and choose the primary one</p>
                    </div>
                  </div>

                  <div className="media-upload-drop">
                    <div className="media-upload-icon">
                      <ImagePlus size={24} />
                    </div>

                    <div>
                      <strong>Upload product images</strong>
                      <p>PNG, JPG or WEBP · Max 5 MB each</p>
                    </div>

                    <button
                      type="button"
                      className="upload-image-btn"
                      onClick={() => mediaInputRef.current?.click()}
                    >
                      <Upload size={15} />
                      Choose Files
                    </button>

                    <input
                      ref={mediaInputRef}
                      type="file"
                      accept={IMAGE_TYPES.join(",")}
                      multiple
                      hidden
                      onChange={handleMediaUpload}
                    />
                  </div>

                  {media.length > 0 ? (
                    renderMediaGrid(media, {
                      onPrimary: setPrimaryImage,
                      onMove: moveMedia,
                      onReplace: replaceMedia,
                      onRemove: removeMedia
                    })
                  ) : (
                    <div className="media-empty">
                      <ImagePlus size={22} />
                      <span>No images added yet</span>
                    </div>
                  )}

                  {mediaError && (
                    <p className="product-form-error">
                      <AlertCircle size={15} />
                      {mediaError}
                    </p>
                  )}
                </section>

                <section className="product-form-section">
                  <div className="product-section-heading">
                    <span>04</span>
                    <div>
                      <h3>Description</h3>
                      <p>Explain the product and its benefits</p>
                    </div>
                  </div>

                  <div className="product-form-group">
                    <label>Product Description</label>
                    <textarea
                      name="description"
                      rows="4"
                      maxLength={10000}
                      value={form.description}
                      onChange={handleChange}
                      placeholder="Enter a detailed product description..."
                    />
                  </div>
                </section>

                <section className="product-form-section">
                  <div className="product-section-heading">
                    <span>05</span>
                    <div>
                      <h3>Specifications</h3>
                      <p>
                        Add technical details displayed in the Specification
                        tab
                      </p>
                    </div>
                  </div>

                  <div className="specification-editor">
                    {form.specifications.map((spec, index) => (
                      <div
                        className="specification-editor-row"
                        key={index}
                      >
                        <input
                          value={spec.label}
                          maxLength={80}
                          onChange={(event) =>
                            updateSpecification(
                              index,
                              "label",
                              event.target.value
                            )
                          }
                          placeholder="Specification name"
                        />

                        <input
                          value={spec.value}
                          maxLength={300}
                          onChange={(event) =>
                            updateSpecification(
                              index,
                              "value",
                              event.target.value
                            )
                          }
                          placeholder="Specification value"
                        />

                        <button
                          type="button"
                          onClick={() => removeSpecification(index)}
                          disabled={form.specifications.length === 1}
                          title="Remove specification"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    ))}

                    <button
                      type="button"
                      className="add-specification-btn"
                      onClick={addSpecification}
                      disabled={form.specifications.length >= 30}
                    >
                      <Plus size={15} />
                      Add Specification
                    </button>
                  </div>
                </section>

                <section className="product-form-section">
                  <div className="product-section-heading">
                    <span>06</span>
                    <div>
                      <h3>Warranty</h3>
                      <p>Warranty duration, coverage and terms</p>
                    </div>
                  </div>

                  <div className="product-form-grid">
                    <div className="product-form-group">
                      <label>Warranty Duration</label>
                      <input
                        name="duration"
                        maxLength={120}
                        value={form.warranty.duration}
                        onChange={handleWarrantyChange}
                        placeholder="Example: 7 days / 6 months"
                      />
                    </div>

                    <div className="product-form-group">
                      <label>Warranty Coverage</label>
                      <input
                        name="coverage"
                        maxLength={120}
                        value={form.warranty.coverage}
                        onChange={handleWarrantyChange}
                        placeholder="Example: Manufacturing defects"
                      />
                    </div>

                    <div className="product-form-group full">
                      <label>Warranty Terms</label>
                      <textarea
                        name="terms"
                        rows="3"
                        maxLength={2000}
                        value={form.warranty.terms}
                        onChange={handleWarrantyChange}
                        placeholder="Enter warranty conditions and instructions..."
                      />
                    </div>
                  </div>
                </section>

                <section className="product-form-section">
                  <div className="product-section-heading">
                    <span>07</span>
                    <div>
                      <h3>Customisation</h3>
                      <p>Ask the customer for a text, photo or video, e.g. for a photo frame</p>
                    </div>
                  </div>

                  <CustomizationEditor
                    enabled={form.customization.enabled}
                    fields={form.customization.fields}
                    onChange={(customization) =>
                      setForm((previous) => ({ ...previous, customization }))
                    }
                  />
                </section>

                {formError && (
                  <p className="product-form-error">
                    <AlertCircle size={15} />
                    {formError}
                  </p>
                )}
              </div>

              <div className="product-modal-footer">
                <button
                  type="button"
                  className="product-cancel-btn"
                  onClick={closeModal}
                  disabled={saving}
                >
                  Cancel
                </button>

                <button type="submit" className="product-save-btn" disabled={saving}>
                  {saving && <Loader2 size={15} className="seller-spin" />}
                  {saving ? "Saving..." : editingId ? "Save Changes" : "Add Product"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {mediaProduct && (
        <div
          className="product-modal-overlay media-modal-overlay"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              closeMediaManager();
            }
          }}
        >
          <div className="product-modal media-modal">
            <div className="product-modal-header">
              <div>
                <h2>Manage Product Images</h2>
                <p>{mediaProduct.name}</p>
              </div>

              <button
                className="product-modal-close"
                onClick={closeMediaManager}
                aria-label="Close media manager"
                disabled={savingMedia}
              >
                <X size={21} />
              </button>
            </div>

            <div className={`product-modal-body ${savingMedia ? "seller-busy" : ""}`}>
              <div className="media-upload-drop">
                <div className="media-upload-icon">
                  <ImagePlus size={24} />
                </div>

                <div>
                  <strong>Add images</strong>
                  <p>PNG, JPG or WEBP · 5 MB maximum per file</p>
                </div>

                <button
                  type="button"
                  className="upload-image-btn"
                  onClick={() => editMediaInputRef.current?.click()}
                >
                  <Upload size={15} />
                  Add Images
                </button>

                <input
                  ref={editMediaInputRef}
                  type="file"
                  accept={IMAGE_TYPES.join(",")}
                  multiple
                  hidden
                  onChange={handleMediaManagerUpload}
                />
              </div>

              {mediaDraft.length ? (
                renderMediaGrid(mediaDraft, {
                  onPrimary: setManagerPrimary,
                  onMove: moveManagerMedia,
                  onReplace: replaceManagerMedia,
                  onRemove: removeManagerMedia
                })
              ) : (
                <div className="media-empty">
                  <ImagePlus size={22} />
                  <span>No images added yet</span>
                </div>
              )}

              {mediaDraftError && (
                <p className="product-form-error">
                  <AlertCircle size={15} />
                  {mediaDraftError}
                </p>
              )}
            </div>

            <div className="product-modal-footer">
              <button
                type="button"
                className="product-cancel-btn"
                onClick={closeMediaManager}
                disabled={savingMedia}
              >
                Cancel
              </button>

              <button
                type="button"
                className="product-save-btn"
                onClick={saveMediaManager}
                disabled={savingMedia}
              >
                {savingMedia && <Loader2 size={15} className="seller-spin" />}
                {savingMedia ? "Saving..." : "Save Images"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SellerProducts;
