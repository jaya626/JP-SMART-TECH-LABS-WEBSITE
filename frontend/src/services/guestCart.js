import { queryClient } from "../lib/queryClient";
import { catalogKeys } from "../queries/catalog";
import { getProductById } from "./productService";
import { requiredFields } from "../utils/customization";
import { stockOf } from "../utils/stock";

// ==========================================
// GUEST CART (signed-out visitors)
// Kept in this browser's localStorage so it survives refreshes and
// restarts. It holds only product ids, material ids and quantities: no
// prices (always read live), no personal or payment details. After
// sign-in it is merged into the account's cart on the server, which is
// then the only copy.
// ==========================================

export const GUEST_CART_KEY = "jp_guest_cart";
export const MAX_GUEST_LINES = 50;
const MAX_QUANTITY = 99;

const newId = () =>
  globalThis.crypto?.randomUUID?.() ||
  `g-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

const clampQuantity = (value) =>
  Math.min(MAX_QUANTITY, Math.max(1, Math.round(Number(value) || 1)));

export const readGuestItems = () => {
  try {
    const items = JSON.parse(localStorage.getItem(GUEST_CART_KEY) || "[]");
    return Array.isArray(items)
      ? items.filter((item) => item && typeof item.productId === "string").slice(0, MAX_GUEST_LINES)
      : [];
  } catch {
    return [];
  }
};

const writeGuestItems = (items) => {
  try {
    if (items.length === 0) localStorage.removeItem(GUEST_CART_KEY);
    else localStorage.setItem(GUEST_CART_KEY, JSON.stringify(items.slice(0, MAX_GUEST_LINES)));
  } catch {
    // Storage full or blocked (private mode): the cart lasts for this page only.
  }
};

export const clearGuestItems = () => writeGuestItems([]);

export const guestItemCount = () =>
  readGuestItems().reduce((total, item) => total + Number(item.quantity || 0), 0);

// Same product and material: one line, like the server cart.
export const addGuestItem = ({ productId, materialId = null, quantity = 1, customization = {} }) => {
  const items = readGuestItems();
  const existing = items.find(
    (item) => item.productId === productId && (item.materialId || null) === (materialId || null)
  );

  if (existing) {
    const next = Number(existing.quantity || 0) + Number(quantity || 1);
    if (next > MAX_QUANTITY) {
      const error = new Error("Maximum cart quantity is 99");
      error.status = 400;
      throw error;
    }
    existing.quantity = next;
    existing.customization = customization || {};
  } else {
    if (items.length >= MAX_GUEST_LINES) {
      const error = new Error("Your cart is full. Sign in to add more products.");
      error.status = 400;
      throw error;
    }
    items.push({
      id: newId(),
      productId,
      materialId: materialId || null,
      quantity: clampQuantity(quantity),
      customization: customization || {},
      addedAt: Date.now(),
    });
  }

  writeGuestItems(items);
  return existing || items[items.length - 1];
};

export const updateGuestItem = (itemId, quantity) => {
  const items = readGuestItems();
  const item = items.find((entry) => entry.id === itemId);
  if (!item) {
    const error = new Error("Cart item not found");
    error.status = 404;
    throw error;
  }
  item.quantity = clampQuantity(quantity);
  writeGuestItems(items);
  return item;
};

export const removeGuestItem = (itemId) =>
  writeGuestItems(readGuestItems().filter((item) => item.id !== itemId));

// A cart in the same shape as GET /cart, built from the public product
// pages (cached), so the cart page needs no special guest code.
export const buildGuestCart = async () => {
  const items = readGuestItems();

  const products = await Promise.all(
    [...new Set(items.map((item) => item.productId))].map((id) =>
      queryClient
        .fetchQuery({ queryKey: catalogKeys.product(id), queryFn: () => getProductById(id) })
        .then((response) => [id, response?.data || null])
        .catch(() => [id, null])
    )
  );
  const byId = Object.fromEntries(products);

  const described = items
    .slice()
    .sort((a, b) => Number(b.addedAt || 0) - Number(a.addedAt || 0))
    .map((item) => {
      const product = byId[item.productId];
      const selection = item.materialId
        ? (product?.product_materials || []).find(
            (entry) => (entry.material_id || entry.materials?.id) === item.materialId
          )
        : null;
      const materialOk = !item.materialId || Boolean(selection?.is_active !== false && selection?.materials);
      // Personalised products need a signed-in customer's details.
      const needsCustomization = requiredFields(product).length > 0;
      const available =
        Boolean(product && (product.status ?? "active") === "active") && materialOk && !needsCustomization;
      const base = product ? Number(product.sale_price_paise ?? product.base_price_paise) : null;
      const unit = available ? base + Number(selection?.additional_price_paise || 0) : null;

      return {
        id: item.id,
        product_id: item.productId,
        material_id: item.materialId,
        quantity: item.quantity,
        customization: item.customization || {},
        products: product
          ? {
              id: product.id,
              name: product.name,
              slug: product.slug,
              base_price_paise: product.base_price_paise,
              sale_price_paise: product.sale_price_paise,
              status: product.status,
              categories: product.categories || null,
              product_images: product.product_images || [],
            }
          : null,
        material: selection?.materials ? { id: selection.materials.id, name: selection.materials.name } : null,
        is_available: available,
        available_quantity: stockOf(product?.available_quantity),
        needs_customization: needsCustomization,
        unit_price_paise: unit,
        line_total_paise: available ? unit * item.quantity : null,
        price_changed: false,
      };
    });

  const available = described.filter((item) => item.is_available);

  return {
    id: "guest",
    is_guest: true,
    items: described,
    summary: {
      line_count: described.length,
      item_count: described.reduce((total, item) => total + item.quantity, 0),
      subtotal_paise: available.reduce((total, item) => total + item.line_total_paise, 0),
      has_unavailable_items: available.length !== described.length,
    },
  };
};

// What the server merge endpoint receives.
export const guestItemsForMerge = () =>
  readGuestItems().map((item) => ({
    productId: item.productId,
    materialId: item.materialId || null,
    quantity: clampQuantity(item.quantity),
    customization: item.customization || {},
  }));
