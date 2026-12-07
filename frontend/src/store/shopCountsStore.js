import { create } from "zustand";

import { getAuthSession } from "../services/api";
import { getCart } from "../services/cartService";
import { getWishlist } from "../services/wishlistService";

const countCartItems = (cart) =>
  (cart?.items || []).reduce(
    (total, item) => total + Number(item.quantity || 0),
    0
  );

// Cart and wishlist badge counts for the Navbar.
// Loaded once per signed-in customer; pages update the counts
// directly after they change the cart or wishlist.
const useShopCountsStore = create((set, get) => ({
  cartCount: 0,
  wishlistCount: 0,
  loadedForUserId: null,

  setCartFromResponse: (cart) => set({ cartCount: countCartItems(cart) }),
  setCartCount: (cartCount) => set({ cartCount }),
  setWishlistCount: (wishlistCount) => set({ wishlistCount }),

  reset: () => set({ cartCount: 0, wishlistCount: 0, loadedForUserId: null }),

  // force = true reloads even if counts were already loaded for this user.
  refresh: async ({ force = false } = {}) => {
    const session = getAuthSession();
    const userId = session?.user?.id;

    if (!session?.access_token || session?.profile?.role !== "customer") {
      if (get().loadedForUserId) get().reset();
      return;
    }

    if (!force && get().loadedForUserId === userId) return;

    set({ loadedForUserId: userId });

    const [cart, wishlist] = await Promise.allSettled([getCart(), getWishlist()]);

    // Ignore results if the user changed while loading.
    if (getAuthSession()?.user?.id !== userId) return;

    set({
      ...(cart.status === "fulfilled" ? { cartCount: countCartItems(cart.value) } : {}),
      ...(wishlist.status === "fulfilled"
        ? { wishlistCount: wishlist.value?.items?.length || 0 }
        : {}),
    });
  },
}));

export default useShopCountsStore;
