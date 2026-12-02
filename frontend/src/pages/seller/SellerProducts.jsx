import { useMemo, useRef, useState } from "react";
import {
  Package, Plus, Search, Edit, Trash2, X, Upload, CheckCircle,
  FileEdit, AlertCircle, ImagePlus, Video, Star, ArrowUp, ArrowDown,
  RotateCcw, Image as ImageIcon
} from "lucide-react";
import "../../styles/seller/seller-products.css";

const MATERIALS = ["PLA", "PETG", "TPU", "PVA", "OTHER"];

const COLOR_CODES = {
  white: "WHT", black: "BLK", red: "RED", blue: "BLU",
  green: "GRN", yellow: "YLW", orange: "ORG", purple: "PUR",
  grey: "GRY", gray: "GRY", natural: "NAT",
  transparent: "CLR", clear: "CLR", multiple: "MUL"
};

const initialProducts = [
  {
    id: 1,
    productId: "JP2026PLA11WHT1201",
    name: "PLA Filament - White",
    material: "PLA",
    category: "Filaments",
    oldPrice: 950,
    price: 850,
    stock: 45,
    status: "Active",
    color: "White",
    media: [],
    description: "High-quality PLA filament suitable for everyday 3D printing.",
    specifications: [
      { label: "Material", value: "PLA" },
      { label: "Filament Diameter", value: "1.75 mm" },
      { label: "Printing Temperature", value: "190â€“220Â°C" },
      { label: "Weight", value: "1 kg" }
    ],
    warranty: {
      duration: "7 days",
      coverage: "Manufacturing defects",
      terms: "Contact JP SMART TECH LABS with your order details for warranty support."
    }
  },
  {
    id: 2,
    productId: "JP2026PETG11BLK1202",
    name: "PETG Filament - Black",
    material: "PETG",
    category: "Filaments",
    oldPrice: 1350,
    price: 1200,
    stock: 32,
    status: "Active",
    color: "Black",
    media: [],
    description: "Durable PETG filament with excellent strength and layer adhesion.",
    specifications: [
      { label: "Material", value: "PETG" },
      { label: "Filament Diameter", value: "1.75 mm" },
      { label: "Weight", value: "1 kg" }
    ],
    warranty: {
      duration: "7 days",
      coverage: "Manufacturing defects",
      terms: "Contact us with your order details for warranty support."
    }
  },
  {
    id: 3,
    productId: "JP2026TPU11NAT1203",
    name: "TPU Flexible Filament",
    material: "TPU",
    category: "Filaments",
    oldPrice: 1650,
    price: 1500,
    stock: 0,
    status: "Out of Stock",
    color: "Natural",
    media: [],
    description: "Flexible filament for elastic and flexible 3D prints.",
    specifications: [
      { label: "Material", value: "TPU" },
      { label: "Filament Diameter", value: "1.75 mm" },
      { label: "Flexibility", value: "Flexible" }
    ],
    warranty: {
      duration: "7 days",
      coverage: "Manufacturing defects",
      terms: "Contact us with your order details for warranty support."
    }
  },
  {
    id: 4,
    productId: "JP2026OTH11MUL1204",
    name: "Custom 3D Printed Model",
    material: "OTHER",
    category: "Custom Prints",
    oldPrice: 2800,
    price: 2500,
    stock: 12,
    status: "Active",
    color: "Multiple",
    media: [],
    description: "Customized 3D printed model based on customer requirements.",
    specifications: [
      { label: "Process", value: "FDM 3D Printing" },
      { label: "Material", value: "As selected" },
      { label: "Customization", value: "Available" }
    ],
    warranty: {
      duration: "7 days",
      coverage: "Manufacturing defects",
      terms: "Custom product warranty is subject to the agreed project specifications."
    }
  },
  {
    id: 5,
    productId: "JP2026PVA11NAT1205",
    name: "PVA Support Filament",
    material: "PVA",
    category: "Filaments",
    oldPrice: 1950,
    price: 1800,
    stock: 8,
    status: "Active",
    color: "Natural",
    media: [],
    description: "Water-soluble support filament for complex prints.",
    specifications: [
      { label: "Material", value: "PVA" },
      { label: "Filament Diameter", value: "1.75 mm" },
      { label: "Solubility", value: "Water-soluble" }
    ],
    warranty: {
      duration: "7 days",
      coverage: "Manufacturing defects",
      terms: "Keep the filament sealed and dry. Contact us for warranty support."
    }
  }
];

const emptyForm = {
  name: "",
  productId: "",
  material: "PLA",
  category: "Filaments",
  oldPrice: "",
  price: "",
  stock: "",
  status: "Active",
  color: "",
  description: "",
  specifications: [{ label: "", value: "" }],
  warranty: { duration: "", coverage: "", terms: "" }
};

const makeId = () =>
  `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

function colorCode(color) {
  const normalized = (color || "").trim().toLowerCase();

  if (COLOR_CODES[normalized]) return COLOR_CODES[normalized];

  const letters = normalized.replace(/[^a-z]/g, "").toUpperCase();

  return (letters.slice(0, 3) || "MUL").padEnd(3, "X");
}

function generateProductId(material, color, products) {
  const now = new Date();

  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const date = String(now.getDate()).padStart(2, "0");

  const materialCode = MATERIALS.includes(material) && material !== "OTHER"
    ? material
    : "OTH";

  const base = `JP${year}${materialCode}${month}${colorCode(color)}${date}`;

  const used = products
    .map((product) => product.productId || "")
    .filter((value) => value.startsWith(base))
    .map((value) => Number(value.slice(base.length)))
    .filter(Number.isFinite);

  const next = String(Math.max(0, ...used) + 1).padStart(2, "0");

  return `${base}${next}`;
}

const SellerProducts = () => {
  const [products, setProducts] = useState(initialProducts);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [media, setMedia] = useState([]);
  const [formError, setFormError] = useState("");
  const [mediaError, setMediaError] = useState("");

  const [mediaProductId, setMediaProductId] = useState(null);
  const [mediaProductName, setMediaProductName] = useState("");
  const [mediaDraft, setMediaDraft] = useState([]);
  const [mediaDraftError, setMediaDraftError] = useState("");

  const [selectedProduct, setSelectedProduct] = useState(null);
  const [previewTab, setPreviewTab] = useState("Description");
  const [previewMediaIndex, setPreviewMediaIndex] = useState(0);

  const mediaInputRef = useRef(null);
  const editMediaInputRef = useRef(null);

  const totalProducts = products.length;
  const activeProducts = products.filter((p) => p.status === "Active").length;
  const draftProducts = products.filter((p) => p.status === "Draft").length;
  const outOfStock = products.filter((p) => Number(p.stock) === 0).length;

  const filteredProducts = useMemo(() => {
    return products.filter((product) => {
      const term = search.toLowerCase();

      const matchesSearch =
        product.name.toLowerCase().includes(term) ||
        (product.productId || "").toLowerCase().includes(term);

      const matchesCategory =
        categoryFilter === "All" || product.category === categoryFilter;

      const matchesStatus =
        statusFilter === "All" || product.status === statusFilter;

      return matchesSearch && matchesCategory && matchesStatus;
    });
  }, [products, search, categoryFilter, statusFilter]);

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
      specifications: [{ label: "", value: "" }]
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
      ...product,
      productId: product.productId,
      specifications: product.specifications?.length
        ? product.specifications.map((item) => ({ ...item }))
        : [{ label: "", value: "" }],
      warranty: {
        ...emptyForm.warranty,
        ...(product.warranty || {})
      }
    });

    setMedia((product.media || []).map((item) => ({ ...item })));
    setFormError("");
    setMediaError("");
    setShowModal(true);
  };

  const closeModal = () => {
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

  const addMediaFiles = (files, setter, currentItems, errorSetter) => {
    const selected = Array.from(files || []);
    if (!selected.length) return;

    const additions = [];

    for (const file of selected) {
      const isImage = file.type.startsWith("image/");
      const isVideo = file.type.startsWith("video/");

      if (!isImage && !isVideo) {
        errorSetter("Only image and video files are supported.");
        continue;
      }

      if (file.size > 50 * 1024 * 1024) {
        errorSetter(`${file.name} is larger than 50 MB.`);
        continue;
      }

      if (
        isVideo &&
        (currentItems.some((item) => item.type === "video") ||
          additions.some((item) => item.type === "video"))
      ) {
        errorSetter("Only one product video is supported per product.");
        continue;
      }

      additions.push({
        id: makeId(),
        type: isImage ? "image" : "video",
        src: URL.createObjectURL(file),
        file,
        name: file.name,
        isPrimary:
          isImage &&
          !currentItems.some((item) => item.type === "image") &&
          !additions.some((item) => item.type === "image"),
        isLocal: true
      });
    }

    if (additions.length) {
      const merged = [...currentItems, ...additions];
      const firstImageIndex = merged.findIndex(
        (item) => item.type === "image"
      );

      if (
        firstImageIndex >= 0 &&
        !merged.some((item) => item.type === "image" && item.isPrimary)
      ) {
        merged[firstImageIndex].isPrimary = true;
      }

      setter(merged);
      errorSetter("");
    }
  };

  const handleMediaUpload = (event) => {
    addMediaFiles(
      event.target.files,
      setMedia,
      media,
      setMediaError
    );

    event.target.value = "";
  };

  const removeMedia = (mediaId) => {
    const item = media.find((entry) => entry.id === mediaId);

    if (item?.isLocal && item.src?.startsWith("blob:")) {
      URL.revokeObjectURL(item.src);
    }

    setMedia((previous) => {
      const next = previous.filter((entry) => entry.id !== mediaId);

      if (!next.some((entry) => entry.isPrimary)) {
        const firstImage = next.find((entry) => entry.type === "image");
        if (firstImage) firstImage.isPrimary = true;
      }

      return next;
    });
  };

  const setPrimaryImage = (mediaId) => {
    setMedia((previous) =>
      previous.map((item) => ({
        ...item,
        isPrimary: item.type === "image" && item.id === mediaId
      }))
    );
  };

  const moveMedia = (index, direction) => {
    setMedia((previous) => {
      const next = [...previous];
      const target = index + direction;

      if (target < 0 || target >= next.length) return previous;

      [next[index], next[target]] = [next[target], next[index]];

      return next;
    });
  };

  const replaceMedia = (mediaId, file) => {
    if (!file) return;

    const current = media.find((item) => item.id === mediaId);

    const valid =
      current?.type === "image"
        ? file.type.startsWith("image/")
        : file.type.startsWith("video/");

    if (!valid) {
      setMediaError(`Choose a ${current?.type || "valid"} file to replace this item.`);
      return;
    }

    if (file.size > 50 * 1024 * 1024) {
      setMediaError("File size must be below 50 MB.");
      return;
    }

    setMedia((previous) =>
      previous.map((item) => {
        if (item.id !== mediaId) return item;

        if (item.isLocal && item.src?.startsWith("blob:")) {
          URL.revokeObjectURL(item.src);
        }

        return {
          ...item,
          src: URL.createObjectURL(file),
          file,
          name: file.name,
          isLocal: true
        };
      })
    );

    setMediaError("");
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    setFormError("");

    if (!form.name.trim()) {
      setFormError("Product name is required.");
      return;
    }

    if (!form.material || !form.color.trim()) {
      setFormError("Select a material and enter the product colour to generate the Product ID.");
      return;
    }

    if (
      form.price === "" ||
      !Number.isFinite(Number(form.price)) ||
      Number(form.price) < 0
    ) {
      setFormError("Enter a valid selling price.");
      return;
    }

    if (
      form.oldPrice !== "" &&
      (!Number.isFinite(Number(form.oldPrice)) || Number(form.oldPrice) < 0)
    ) {
      setFormError("Enter a valid old price or leave it blank.");
      return;
    }

    if (
      form.oldPrice !== "" &&
      Number(form.oldPrice) < Number(form.price)
    ) {
      setFormError("Old price should be equal to or higher than the selling price.");
      return;
    }

    if (
      form.stock === "" ||
      !Number.isInteger(Number(form.stock)) ||
      Number(form.stock) < 0
    ) {
      setFormError("Enter a valid stock quantity.");
      return;
    }

    const cleanSpecifications = form.specifications
      .map((item) => ({
        label: item.label.trim(),
        value: item.value.trim()
      }))
      .filter((item) => item.label && item.value);

    const productData = {
      ...form,
      name: form.name.trim(),
      productId:
        editingId !== null
          ? form.productId
          : generateProductId(form.material, form.color, products),
      oldPrice: form.oldPrice === "" ? null : Number(form.oldPrice),
      price: Number(form.price),
      stock: Number(form.stock),
      specifications: cleanSpecifications,
      media: media.map(({ file, isLocal, ...item }, index) => ({
        ...item,
        order: index + 1
      })),
      image:
        media.find(
          (item) => item.type === "image" && item.isPrimary
        )?.src || "",
      status:
        Number(form.stock) === 0 && form.status === "Active"
          ? "Out of Stock"
          : form.status
    };

    if (editingId !== null) {
      setProducts((previous) =>
        previous.map((product) =>
          product.id === editingId
            ? { ...product, ...productData }
            : product
        )
      );
    } else {
      setProducts((previous) => [
        { id: Date.now(), ...productData },
        ...previous
      ]);
    }

    setShowModal(false);
    setEditingId(null);
    setForm(emptyForm);
    setMedia([]);
    setFormError("");
  };

  const handleDelete = (id) => {
    if (!window.confirm("Are you sure you want to delete this product?")) {
      return;
    }

    setProducts((previous) =>
      previous.filter((product) => product.id !== id)
    );
  };

  const getStatusClass = (status) => {
    if (status === "Active") return "active";
    if (status === "Draft") return "draft";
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

  const openMediaManager = (product) => {
    setMediaProductId(product.id);
    setMediaProductName(product.name);
    setMediaDraft(
      (product.media || []).map((item) => ({ ...item }))
    );
    setMediaDraftError("");
  };

  const closeMediaManager = () => {
    setMediaProductId(null);
    setMediaProductName("");
    setMediaDraft([]);
    setMediaDraftError("");
  };

  const updateMediaDraft = (updater) => {
    setMediaDraft((previous) =>
      typeof updater === "function" ? updater(previous) : updater
    );
  };

  const handleMediaManagerUpload = (event) => {
    const selected = Array.from(event.target.files || []);
    if (!selected.length) return;

    const additions = [];

    for (const file of selected) {
      const isImage = file.type.startsWith("image/");
      const isVideo = file.type.startsWith("video/");

      if (!isImage && !isVideo) {
        setMediaDraftError("Only image and video files are supported.");
        continue;
      }

      if (file.size > 50 * 1024 * 1024) {
        setMediaDraftError(`${file.name} is larger than 50 MB.`);
        continue;
      }

      if (
        isVideo &&
        [...mediaDraft, ...additions].some(
          (item) => item.type === "video"
        )
      ) {
        setMediaDraftError("Only one product video is supported per product.");
        continue;
      }

      additions.push({
        id: makeId(),
        type: isImage ? "image" : "video",
        src: URL.createObjectURL(file),
        file,
        name: file.name,
        isPrimary:
          isImage &&
          ![...mediaDraft, ...additions].some(
            (item) => item.type === "image"
          ),
        isLocal: true
      });
    }

    if (additions.length) {
      updateMediaDraft((previous) => [...previous, ...additions]);
      setMediaDraftError("");
    }

    event.target.value = "";
  };

  const removeManagerMedia = (mediaId) => {
    updateMediaDraft((previous) => {
      const next = previous.filter((item) => item.id !== mediaId);

      if (!next.some((item) => item.isPrimary)) {
        const first = next.find((item) => item.type === "image");
        if (first) first.isPrimary = true;
      }

      return next;
    });
  };

  const moveManagerMedia = (index, direction) => {
    updateMediaDraft((previous) => {
      const next = [...previous];
      const target = index + direction;

      if (target < 0 || target >= next.length) return previous;

      [next[index], next[target]] = [next[target], next[index]];

      return next;
    });
  };

  const replaceManagerMedia = (mediaId, file) => {
    if (!file) return;

    const current = mediaDraft.find((item) => item.id === mediaId);

    const valid =
      current?.type === "image"
        ? file.type.startsWith("image/")
        : file.type.startsWith("video/");

    if (!valid) {
      setMediaDraftError(`Choose a ${current?.type || "valid"} file to replace this item.`);
      return;
    }

    if (file.size > 50 * 1024 * 1024) {
      setMediaDraftError("File size must be below 50 MB.");
      return;
    }

    updateMediaDraft((previous) =>
      previous.map((item) =>
        item.id === mediaId
          ? {
              ...item,
              src: URL.createObjectURL(file),
              file,
              name: file.name,
              isLocal: true
            }
          : item
      )
    );

    setMediaDraftError("");
  };

  const saveMediaManager = () => {
    setProducts((previous) =>
      previous.map((product) => {
        if (product.id !== mediaProductId) return product;

        const cleanMedia = mediaDraft.map(
          ({ file, isLocal, ...item }, index) => ({
            ...item,
            order: index + 1
          })
        );

        return {
          ...product,
          media: cleanMedia,
          image:
            mediaDraft.find(
              (item) => item.type === "image" && item.isPrimary
            )?.src || ""
        };
      })
    );

    closeMediaManager();
  };

  return (
    <div className="seller-products">
      <section className="products-page-header">
        <div>
          <h2>My Products</h2>
          <p>Manage your products, pricing, media and availability.</p>
        </div>

        <button className="add-product-btn" onClick={openAddModal}>
          <Plus size={18} />
          Add New Product
        </button>
      </section>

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
              Showing {filteredProducts.length} of {totalProducts} products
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
            value={categoryFilter}
            onChange={(event) => setCategoryFilter(event.target.value)}
            className="product-filter"
          >
            <option value="All">All Categories</option>
            <option value="Filaments">Filaments</option>
            <option value="Custom Prints">Custom Prints</option>
            <option value="Prototypes">Prototypes</option>
          </select>

          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            className="product-filter"
          >
            <option value="All">All Status</option>
            <option value="Active">Active</option>
            <option value="Draft">Draft</option>
            <option value="Out of Stock">Out of Stock</option>
          </select>
        </div>

        <div className="products-table-wrapper">
          <table className="seller-products-table">
            <thead>
              <tr>
                <th>Product</th>
                <th>Category</th>
                <th>Media</th>
                <th>Price</th>
                <th>Stock</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {filteredProducts.map((product) => {
                const images = (product.media || []).filter(
                  (item) => item.type === "image"
                );

                const videos = (product.media || []).filter(
                  (item) => item.type === "video"
                );

                const primary =
                  images.find((item) => item.isPrimary) || images[0];

                return (
                  <tr key={product.id}>
                    <td>
                      <button
                        type="button"
                        className="product-open-trigger"
                        onClick={() => openProductPreview(product)}
                      >
                        <span className="product-thumbnail">
                          {primary?.src || product.image ? (
                            <img
                              src={primary?.src || product.image}
                              alt={product.name}
                            />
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
                        <span>{images.length} img</span>
                        {videos.length > 0 && (
                          <span>{videos.length} video</span>
                        )}
                      </button>
                    </td>

                    <td className="product-price">
                      <strong>
                        ₹{Number(product.price).toLocaleString("en-IN")}
                      </strong>

                      {product.oldPrice &&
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

                        <button
                          className="product-action delete"
                          title="Delete product"
                          onClick={() => handleDelete(product.id)}
                        >
                          <Trash2 size={16} />
                        </button>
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
                      <p>Try changing your search or filters.</p>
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

        const gallery = (product.media || []).filter(
          (item) => item.type === "image" || item.type === "video"
        );

        const activeMedia =
          gallery[previewMediaIndex] ||
          gallery.find((item) => item.isPrimary) ||
          null;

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
                    {activeMedia?.type === "video" ? (
                      <video src={activeMedia.src} controls />
                    ) : activeMedia?.src || product.image ? (
                      <img
                        src={activeMedia?.src || product.image}
                        alt={product.name}
                      />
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
                          key={item.id || index}
                          className={
                            previewMediaIndex === index ? "active" : ""
                          }
                          onClick={() => setPreviewMediaIndex(index)}
                        >
                          {item.type === "video" ? (
                            <span className="preview-video-thumb">
                              <Video size={20} />
                            </span>
                          ) : (
                            <img
                              src={item.src}
                              alt={`${product.name} ${index + 1}`}
                            />
                          )}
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
                      <strong>{product.material || "â€”"}</strong>
                    </div>

                    <div>
                      <span>Colour</span>
                      <strong>{product.color || "â€”"}</strong>
                    </div>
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
                <p>Enter product details, media, specifications and warranty.</p>
              </div>

              <button
                className="product-modal-close"
                onClick={closeModal}
                aria-label="Close modal"
              >
                <X size={21} />
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="product-modal-body">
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

                    <div className="product-form-group">
                      <label>Material *</label>
                      <select
                        name="material"
                        value={form.material}
                        onChange={handleChange}
                      >
                        {MATERIALS.map((material) => (
                          <option key={material} value={material}>
                            {material === "OTHER" ? "Other / Custom" : material}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="product-form-group">
                      <label>Category *</label>
                      <select
                        name="category"
                        value={form.category}
                        onChange={handleChange}
                      >
                        <option value="Filaments">Filaments</option>
                        <option value="Custom Prints">Custom Prints</option>
                        <option value="Prototypes">Prototypes</option>
                      </select>
                    </div>

                    <div className="product-form-group">
                      <label>Product Colour *</label>
                      <input
                        name="color"
                        value={form.color}
                        onChange={handleChange}
                        placeholder="Example: White"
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
                        <option value="Active">Active</option>
                        <option value="Draft">Draft</option>
                      </select>
                    </div>
                  </div>
                </section>

                <section className="product-form-section">
                  <div className="product-section-heading">
                    <span>02</span>
                    <div>
                      <h3>Pricing</h3>
                      <p>Set the original price and current selling price</p>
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
                        min="0"
                        step="0.01"
                        value={form.price}
                        onChange={handleChange}
                        placeholder="Example: 999"
                        required
                      />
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
                      <h3>Product Media</h3>
                      <p>Add multiple product images and one product video</p>
                    </div>
                  </div>

                  <div className="media-upload-drop">
                    <div className="media-upload-icon">
                      <ImagePlus size={24} />
                    </div>

                    <div>
                      <strong>Upload product images or video</strong>
                      <p>
                        Images: PNG, JPG, WEBP Â· Video: MP4, WEBM Â· Max 50 MB
                        each
                      </p>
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
                      accept="image/*,video/mp4,video/webm"
                      multiple
                      hidden
                      onChange={handleMediaUpload}
                    />
                  </div>

                  {media.length > 0 ? (
                    <div className="media-manager-grid">
                      {media.map((item, index) => (
                        <div className="media-manager-item" key={item.id}>
                          <div className="media-preview">
                            {item.type === "image" ? (
                              <img
                                src={item.src}
                                alt={item.name || "Product image"}
                              />
                            ) : (
                              <video src={item.src} controls />
                            )}

                            {item.isPrimary && (
                              <span className="primary-media-badge">
                                <Star size={12} fill="currentColor" />
                                Primary
                              </span>
                            )}
                          </div>

                          <div className="media-item-name" title={item.name}>
                            {item.name || `Media ${index + 1}`}
                          </div>

                          <div className="media-item-actions">
                            {item.type === "image" && (
                              <button
                                type="button"
                                onClick={() => setPrimaryImage(item.id)}
                                title="Set primary image"
                              >
                                <Star size={14} />
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => moveMedia(index, -1)}
                              disabled={index === 0}
                              title="Move up"
                            >
                              <ArrowUp size={14} />
                            </button>

                            <button
                              type="button"
                              onClick={() => moveMedia(index, 1)}
                              disabled={index === media.length - 1}
                              title="Move down"
                            >
                              <ArrowDown size={14} />
                            </button>

                            <label
                              className="media-replace-btn"
                              title="Replace media"
                            >
                              <RotateCcw size={14} />
                              <input
                                type="file"
                                accept={
                                  item.type === "image"
                                    ? "image/*"
                                    : "video/mp4,video/webm"
                                }
                                hidden
                                onChange={(event) => {
                                  replaceMedia(
                                    item.id,
                                    event.target.files?.[0]
                                  );
                                  event.target.value = "";
                                }}
                              />
                            </label>

                            <button
                              type="button"
                              className="media-remove-btn"
                              onClick={() => removeMedia(item.id)}
                              title="Remove media"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="media-empty">
                      <ImagePlus size={22} />
                      <span>No media added yet</span>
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
                        value={form.warranty.duration}
                        onChange={handleWarrantyChange}
                        placeholder="Example: 7 days / 6 months"
                      />
                    </div>

                    <div className="product-form-group">
                      <label>Warranty Coverage</label>
                      <input
                        name="coverage"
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
                        value={form.warranty.terms}
                        onChange={handleWarrantyChange}
                        placeholder="Enter warranty conditions and instructions..."
                      />
                    </div>
                  </div>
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
                >
                  Cancel
                </button>

                <button type="submit" className="product-save-btn">
                  {editingId ? "Save Changes" : "Add Product"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {mediaProductId !== null && (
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
                <h2>Manage Product Media</h2>
                <p>{mediaProductName}</p>
              </div>

              <button
                className="product-modal-close"
                onClick={closeMediaManager}
                aria-label="Close media manager"
              >
                <X size={21} />
              </button>
            </div>

            <div className="product-modal-body">
              <div className="media-upload-drop">
                <div className="media-upload-icon">
                  <ImagePlus size={24} />
                </div>

                <div>
                  <strong>Add images or video</strong>
                  <p>One video maximum Â· 50 MB maximum per file</p>
                </div>

                <button
                  type="button"
                  className="upload-image-btn"
                  onClick={() => editMediaInputRef.current?.click()}
                >
                  <Upload size={15} />
                  Add Media
                </button>

                <input
                  ref={editMediaInputRef}
                  type="file"
                  accept="image/*,video/mp4,video/webm"
                  multiple
                  hidden
                  onChange={handleMediaManagerUpload}
                />
              </div>

              {mediaDraft.length ? (
                <div className="media-manager-grid">
                  {mediaDraft.map((item, index) => (
                    <div className="media-manager-item" key={item.id}>
                      <div className="media-preview">
                        {item.type === "image" ? (
                          <img
                            src={item.src}
                            alt={item.name || "Product image"}
                          />
                        ) : (
                          <video src={item.src} controls />
                        )}

                        {item.isPrimary && (
                          <span className="primary-media-badge">
                            <Star size={12} fill="currentColor" />
                            Primary
                          </span>
                        )}
                      </div>

                      <div className="media-item-name" title={item.name}>
                        {item.name || `Media ${index + 1}`}
                      </div>

                      <div className="media-item-actions">
                        {item.type === "image" && (
                          <button
                            type="button"
                            onClick={() =>
                              updateMediaDraft((previous) =>
                                previous.map((entry) => ({
                                  ...entry,
                                  isPrimary:
                                    entry.type === "image" &&
                                    entry.id === item.id
                                }))
                              )
                            }
                            title="Set primary image"
                          >
                            <Star size={14} />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => moveManagerMedia(index, -1)}
                          disabled={index === 0}
                          title="Move up"
                        >
                          <ArrowUp size={14} />
                        </button>

                        <button
                          type="button"
                          onClick={() => moveManagerMedia(index, 1)}
                          disabled={index === mediaDraft.length - 1}
                          title="Move down"
                        >
                          <ArrowDown size={14} />
                        </button>

                        <label
                          className="media-replace-btn"
                          title="Replace media"
                        >
                          <RotateCcw size={14} />
                          <input
                            type="file"
                            accept={
                              item.type === "image"
                                ? "image/*"
                                : "video/mp4,video/webm"
                            }
                            hidden
                            onChange={(event) => {
                              replaceManagerMedia(
                                item.id,
                                event.target.files?.[0]
                              );
                              event.target.value = "";
                            }}
                          />
                        </label>

                        <button
                          type="button"
                          className="media-remove-btn"
                          onClick={() => removeManagerMedia(item.id)}
                          title="Remove media"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="media-empty">
                  <ImagePlus size={22} />
                  <span>No media added yet</span>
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
              >
                Cancel
              </button>

              <button
                type="button"
                className="product-save-btn"
                onClick={saveMediaManager}
              >
                Save Media
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SellerProducts;
