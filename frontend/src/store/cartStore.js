
import { create } from "zustand";
import { persist } from "zustand/middleware";

const useCartStore = create(
  persist(
    (set) => ({
      items: [],

      addToCart: (product) =>
        set((state) => {
          const existing = state.items.find(
            (item) => item.id === product.id
          );

          if (existing) {
            return {
              items: state.items.map((item) =>
                item.id === product.id
                  ? {
                      ...item,
                      quantity: Math.min(
                        product.stock,
                        item.quantity + 1
                      ),
                    }
                  : item
              ),
            };
          }

          return {
            items: [
              ...state.items,
              { id: product.id, quantity: 1 },
            ],
          };
        }),

      updateQuantity: (id, quantity, stock) =>
        set((state) => ({
          items:
            quantity <= 0
              ? state.items.filter((item) => item.id !== id)
              : state.items.map((item) =>
                  item.id === id
                    ? {
                        ...item,
                        quantity: Math.min(quantity, stock),
                      }
                    : item
                ),
        })),

      removeFromCart: (id) =>
        set((state) => ({
          items: state.items.filter((item) => item.id !== id),
        })),

      clearCart: () => set({ items: [] }),
    }),
    {
      name: "jp-smart-tech-cart",
    }
  )
);

export default useCartStore;
