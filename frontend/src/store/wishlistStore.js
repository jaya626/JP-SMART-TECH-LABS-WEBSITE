
import { create } from "zustand";
import { persist } from "zustand/middleware";

const useWishlistStore = create(
  persist(
    (set) => ({
      items: [],

      // Add or remove a product from wishlist
      toggleWishlist: (productId) =>
        set((state) => ({
          items: state.items.includes(productId)
            ? state.items.filter((id) => id !== productId)
            : [...state.items, productId],
        })),

      // Check whether product is wishlisted
      isWishlisted: (productId) => {
        return useWishlistStore
          .getState()
          .items.includes(productId);
      },

      // Remove product
      removeFromWishlist: (productId) =>
        set((state) => ({
          items: state.items.filter(
            (id) => id !== productId
          ),
        })),

      // Clear wishlist
      clearWishlist: () => set({ items: [] }),
    }),
    {
      name: "jp-smart-tech-wishlist",
    }
  )
);

export default useWishlistStore;
