import { dehydrate, hydrate } from "@tanstack/react-query";

import { AUTH_CHANGE_EVENT, AUTH_STORAGE_KEY, getAuthSession, usesSellerPortal } from "../services/api";
import { CONSENT_EVENT, hasConsent, SAVED_CATALOG_KEY } from "./consent";
import { CATALOG_KEY } from "./queryClient";

// ==========================================
// THE SHOP AS LAST SEEN, KEPT IN THIS BROWSER
// On the next visit products, categories and offers show at once, also while
// the server is still waking up; fresh data replaces them in the background.
// Only with consent for "preferences", only public shop data, and never for
// sellers, who also see inactive products.
// ==========================================

const MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000;
const MAX_CHARS = 400 * 1000;
const SAVE_DELAY_MS = 1500;

const allowed = () =>
  hasConsent("preferences") && !usesSellerPortal(getAuthSession()?.profile?.role);

export const forgetCatalog = () => {
  try {
    localStorage.removeItem(SAVED_CATALOG_KEY);
  } catch {
    // Storage unavailable: nothing was saved.
  }
};

export const restoreCatalog = (client, now = Date.now()) => {
  if (!allowed()) return;
  try {
    const saved = JSON.parse(localStorage.getItem(SAVED_CATALOG_KEY) || "null");
    if (!saved) return;
    if (now - saved.at > MAX_AGE_MS) forgetCatalog();
    else hydrate(client, saved.state);
  } catch {
    forgetCatalog();
  }
};

export const saveCatalog = (client, now = Date.now()) => {
  if (!allowed()) return;
  const state = dehydrate(client, {
    shouldDehydrateQuery: ({ queryKey, state: { status, data } }) =>
      queryKey[0] === CATALOG_KEY && status === "success" &&
      // Searches are not worth keeping, and only the first page of a list.
      !queryKey[2]?.search && !(data?.pages?.length > 1),
  });
  const text = JSON.stringify({ at: now, state });
  try {
    if (text.length <= MAX_CHARS) localStorage.setItem(SAVED_CATALOG_KEY, text);
  } catch {
    // Storage full or unavailable: the next visit loads as usual.
  }
};

export const keepCatalog = (client) => {
  restoreCatalog(client);

  let timer = 0;
  const later = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => saveCatalog(client), SAVE_DELAY_MS);
  };

  client.getQueryCache().subscribe((event) => {
    if (event.type === "updated" && event.action.type === "success") later();
  });
  window.addEventListener(CONSENT_EVENT, later);

  // A seller signed in, here or in another tab.
  const check = () => usesSellerPortal(getAuthSession()?.profile?.role) && forgetCatalog();
  window.addEventListener(AUTH_CHANGE_EVENT, check);
  window.addEventListener("storage", (event) => event.key === AUTH_STORAGE_KEY && check());
};
