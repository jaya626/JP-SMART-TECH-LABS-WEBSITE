import { QueryClient } from "@tanstack/react-query";

// ==========================================
// BROWSER CACHE FOR PUBLIC CATALOGUE DATA
// Products, categories and offers are kept in memory for this tab, so
// moving between pages shows them at once and refreshes them quietly in
// the background. Nothing is written to disk, and nothing personal is
// cached here: carts, wishlists, orders and account data still load fresh
// through their own pages.
// ==========================================

export const CATALOG_KEY = "catalog";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Shown without a network request for a minute, then refreshed in
      // the background the next time a page needs it.
      staleTime: 60 * 1000,
      // Dropped from memory ten minutes after no page uses it.
      gcTime: 10 * 60 * 1000,
      // The API client already retries reads when the server is waking up
      // or unreachable; one more try here covers anything else, but never
      // a 4xx answer (not found, not allowed), which would not change.
      retry: (failureCount, error) =>
        failureCount < 1 && !(error?.status >= 400 && error?.status < 500),
      refetchOnWindowFocus: false,
    },
  },
});

// After a change that can alter what the shop shows (seller edits, an
// order moving stock, a review), mark the catalogue as out of date: pages
// on screen refetch now, the rest the next time they open.
export const invalidateCatalog = () =>
  queryClient.invalidateQueries({ queryKey: [CATALOG_KEY] });

// On sign-in, sign-out or account switch: what a seller sees (inactive
// products, for example) must not be shown to the next person.
export const resetQueryCache = () => queryClient.clear();
