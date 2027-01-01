import { useInfiniteQuery, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";

import { CATALOG_KEY } from "../lib/queryClient";
import { getCategories } from "../services/categoryService";
import { getProductById, getProducts } from "../services/productService";
import { getPromoBanners, getStoreInfo } from "../services/promotionService";

// ==========================================
// PUBLIC CATALOGUE QUERIES
// Every key starts with CATALOG_KEY so one invalidation refreshes them all.
// ==========================================

export const catalogKeys = {
  categories: () => [CATALOG_KEY, "categories"],
  banners: () => [CATALOG_KEY, "banners"],
  storeInfo: () => [CATALOG_KEY, "store-info"],
  products: (params) => [CATALOG_KEY, "products", params],
  productPages: (params) => [CATALOG_KEY, "product-pages", params],
  product: (id) => [CATALOG_KEY, "product", id],
};

const asArray = (response) => {
  if (Array.isArray(response)) return response;
  if (Array.isArray(response?.data)) return response.data;
  return [];
};

// Active categories (the API answer's data array). Categories change
// rarely, so they are kept fresh for five minutes.
export const useCategories = (options = {}) =>
  useQuery({
    queryKey: catalogKeys.categories(),
    queryFn: async () => asArray(await getCategories()),
    staleTime: 5 * 60 * 1000,
    ...options,
  });

export const usePromoBanners = (options = {}) =>
  useQuery({
    queryKey: catalogKeys.banners(),
    queryFn: getPromoBanners,
    ...options,
  });

// True only when the store has a GSTIN and a GST rate saved, so the site never
// promises GST invoices that would come out as plain ones.
export const useGstInvoices = () => {
  const { data } = useQuery({
    queryKey: catalogKeys.storeInfo(),
    queryFn: getStoreInfo,
    staleTime: 10 * 60 * 1000,
  });
  return data?.gstInvoices === true;
};

// One page of products: the raw API answer ({ data, pagination }).
export const useProducts = (params, options = {}) =>
  useQuery({
    queryKey: catalogKeys.products(params),
    queryFn: () => getProducts(params),
    ...options,
  });

// The shop's endless list. Each page is the raw API answer.
export const useProductPages = (params, options = {}) =>
  useInfiniteQuery({
    queryKey: catalogKeys.productPages(params),
    queryFn: ({ pageParam }) => getProducts({ ...params, page: pageParam }),
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages) => {
      const pagination = lastPage?.pagination || {};
      const page = Number(pagination.page) || allPages.length;
      const totalPages = Number(pagination.totalPages) || 0;
      // Stop if the server returned nothing, even if the total says otherwise.
      if (asArray(lastPage).length === 0) return undefined;
      return page < totalPages ? page + 1 : undefined;
    },
    ...options,
  });

// A product as some list already loaded it: name, price and photos, but no
// materials, description or stock.
const productFromLists = (client, productId) => {
  for (const [, answer] of client.getQueriesData({ queryKey: [CATALOG_KEY] })) {
    for (const page of answer?.pages || [answer]) {
      const found = Array.isArray(page?.data) && page.data.find(
        (item) => item.id === productId && item.base_price_paise !== undefined
      );
      if (found) return { success: true, data: found };
    }
  }
  return undefined;
};

const productQuery = (productId) => ({
  queryKey: catalogKeys.product(productId),
  queryFn: () => getProductById(productId),
});

// One product: the raw API answer. Until it arrives, isPlaceholderData is
// true and the data is what a list showed.
export const useProduct = (productId, options = {}) => {
  const client = useQueryClient();
  return useQuery({
    ...productQuery(productId),
    enabled: Boolean(productId),
    placeholderData: () => productFromLists(client, productId),
    ...options,
  });
};

// Several products at once, one query result each, in the same order.
export const useProductsById = (ids) => {
  const client = useQueryClient();
  return useQueries({
    queries: ids.map((id) => ({ ...productQuery(id), placeholderData: () => productFromLists(client, id) })),
  });
};

export const prefetchProduct = (client, productId) =>
  client.prefetchQuery(productQuery(productId));

// Asked for as soon as the app starts, next to the page's own files.
export const prefetchCategories = (client) =>
  client.prefetchQuery({
    queryKey: catalogKeys.categories(),
    queryFn: async () => asArray(await getCategories()),
    staleTime: 5 * 60 * 1000,
  });
