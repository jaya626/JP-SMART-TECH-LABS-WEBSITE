import { create } from "zustand";

import { getAuthSession, isSignedIn } from "../services/api";
import { getCart } from "../services/cartService";
import { guestItemCount } from "../services/guestCart";
import { hasConsent } from "../lib/consent";
import { getWishlist } from "../services/wishlistService";

const countCartItems = (cart) =>
  (cart?.items || []).reduce(
    (total, item) => total + Number(item.quantity || 0),
    0
  );

// Last known counts are kept for the browser tab, so the badges show the
// right number straight away instead of starting from 0 on every page.
const CACHE_KEY = "jp-shop-counts";

const readCachedCounts = () => {
  // Signed-out visitors: the guest cart lives in this browser.
  if (!isSignedIn(getAuthSession())) {
    return { cartCount: guestItemCount(), wishlistCount: 0 };
  }
  try {
    const cached = JSON.parse(sessionStorage.getItem(CACHE_KEY) || "null");
    const userId = getAuthSession()?.user?.id;
    if (cached && userId && cached.userId === userId) {
      return {
        cartCount: Number(cached.cartCount) || 0,
        wishlistCount: Number(cached.wishlistCount) || 0,
      };
    }
  } catch {
    // Ignore unreadable cache.
  }
  return { cartCount: 0, wishlistCount: 0 };
};

const writeCachedCounts = ({ cartCount, wishlistCount }) => {
  try {
    const userId = getAuthSession()?.user?.id;
    // A convenience only: kept just with consent for "preferences".
    if (!userId || !hasConsent("preferences")) {
      sessionStorage.removeItem(CACHE_KEY);
      return;
    }
    sessionStorage.setItem(
      CACHE_KEY,
      JSON.stringify({ userId, cartCount, wishlistCount })
    );
  } catch {
    // Storage may be unavailable (private mode); counts still work.
  }
};

// Cart and wishlist badge counts for the Navbar.
// Loaded once per signed-in customer; pages update the counts
// directly after they change the cart or wishlist.
const useShopCountsStore = create((set, get) => ({
  ...readCachedCounts(),
  loadedForUserId: null,

  setCartFromResponse: (cart) => set({ cartCount: countCartItems(cart) }),
  setCartCount: (cartCount) => set({ cartCount }),
  setWishlistCount: (wishlistCount) => set({ wishlistCount }),

  reset: () => set({ cartCount: 0, wishlistCount: 0, loadedForUserId: null }),

  // force = true reloads even if counts were already loaded for this user.
  refresh: async ({ force = false } = {}) => {
    const session = getAuthSession();
    const userId = session?.user?.id;

    if (!isSignedIn(session)) {
      set({ cartCount: guestItemCount(), wishlistCount: 0, loadedForUserId: null });
      return;
    }

    if (session?.profile?.role !== "customer") {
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

useShopCountsStore.subscribe((state) => writeCachedCounts(state));

export default useShopCountsStore;
