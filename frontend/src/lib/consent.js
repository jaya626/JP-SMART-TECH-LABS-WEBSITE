// Cookie and storage consent.
//
// Essential: always on, needed for the site to work (sign-in cookies,
//   security checks, guest cart, payments).
// Preferences: remembers choices such as light or dark theme.
// Analytics: Google Analytics, loaded by lib/analytics.js. Anything added
//   later must also wait for hasConsent("analytics") or onConsent(...).
//
// The choice is kept in this browser (localStorage) and can be changed
// at any time from "Cookie settings" in the footer.

export const CONSENT_KEY = "jp_cookie_consent";
// Bump when the categories change so visitors are asked again.
export const CONSENT_VERSION = 2; // 2: Google Analytics added
export const CONSENT_EVENT = "jp:consent-change";
export const OPEN_SETTINGS_EVENT = "jp:open-cookie-settings";


// Products, categories and offers as last seen (lib/savedCatalog.js).
export const SAVED_CATALOG_KEY = "jp-catalog";

// The parts of the customise page's guide already seen (lib/studioGuide.js).
export const GUIDE_KEY = "jp-studio-guide";

// Storage that belongs to the "preferences" category, removed when it is refused.
const PREFERENCE_KEYS = { local: ["jp-theme", SAVED_CATALOG_KEY, GUIDE_KEY], session: ["jp-shop-counts"] };

const hasWindow = () => typeof window !== "undefined";

export function getConsent() {
  if (!hasWindow()) return null;
  try {
    const saved = JSON.parse(window.localStorage.getItem(CONSENT_KEY) || "null");
    if (!saved || saved.version !== CONSENT_VERSION) return null;
    return {
      version: CONSENT_VERSION,
      essential: true,
      preferences: saved.preferences === true,
      analytics: saved.analytics === true,
      decidedAt: saved.decidedAt || null,
    };
  } catch {
    return null;
  }
}

export const hasDecided = () => getConsent() !== null;

// Essential is always allowed; optional categories only after an explicit yes.
export function hasConsent(category) {
  if (category === "essential") return true;
  return getConsent()?.[category] === true;
}

function removePreferenceStorage() {
  for (const key of PREFERENCE_KEYS.local) {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Storage unavailable.
    }
  }
  for (const key of PREFERENCE_KEYS.session) {
    try {
      window.sessionStorage.removeItem(key);
    } catch {
      // Storage unavailable.
    }
  }
}

export function saveConsent({ preferences = false, analytics = false } = {}) {
  if (!hasWindow()) return null;

  const consent = {
    version: CONSENT_VERSION,
    essential: true,
    preferences: preferences === true,
    analytics: analytics === true,
    decidedAt: new Date().toISOString(),
  };

  try {
    window.localStorage.setItem(CONSENT_KEY, JSON.stringify(consent));
  } catch {
    // Private mode: the choice lasts for this visit only.
  }

  if (!consent.preferences) removePreferenceStorage();

  window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: consent }));
  return consent;
}

export const acceptAll = () => saveConsent({ preferences: true, analytics: true });
export const rejectOptional = () => saveConsent({ preferences: false, analytics: false });

export function openCookieSettings() {
  if (hasWindow()) window.dispatchEvent(new Event(OPEN_SETTINGS_EVENT));
}

// Runs callback once the category is allowed: now, or when the visitor
// agrees later. Returns an unsubscribe function.
export function onConsent(category, callback) {
  if (!hasWindow()) return () => {};
  if (hasConsent(category)) {
    callback();
    return () => {};
  }
  const listener = (event) => {
    if (event.detail?.[category] === true) {
      window.removeEventListener(CONSENT_EVENT, listener);
      callback();
    }
  };
  window.addEventListener(CONSENT_EVENT, listener);
  return () => window.removeEventListener(CONSENT_EVENT, listener);
}
