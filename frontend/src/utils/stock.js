// Most of one product a customer can have in the cart.
export const MAX_CART_QUANTITY = 99;

// The server sends available_quantity only for products with limited stock.
export const stockOf = (value) =>
  value === null || value === undefined || !Number.isFinite(Number(value))
    ? null
    : Math.max(0, Number(value));

// How many this cart line may hold: every line of the same product (another
// material, another photo) shares its stock.
export const lineLimit = (stock, otherLines = 0) =>
  stock === null ? MAX_CART_QUANTITY : Math.max(0, Math.min(MAX_CART_QUANTITY, stock - otherLines));

export const stockMessage = (stock) =>
  stock === null || stock >= 10 ? "" : stock === 0 ? "Out of stock" : `Only ${stock} left in stock`;
