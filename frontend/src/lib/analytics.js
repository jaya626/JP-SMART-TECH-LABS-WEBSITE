// Google Tag Manager, which loads Google Analytics.
//
// Starts only on the live site, after the visitor allows "analytics", and
// never on pages whose address can hold a sign-in token or on seller pages.
// Loaded from here because the Content-Security-Policy forbids inline scripts.
import { hasConsent } from "./consent";

const CONTAINER_ID = "GTM-WK8B8C93";
const MEASUREMENT_ID = "G-00N9TVET47";
const LIVE_HOSTS = ["www.jpsmarttechlabs.com", "jpsmarttechlabs.com"];
const PRIVATE_PATHS = /^\/(auth|reset-password|verify-email|seller)(\/|$)/;

let loaded = false;

function gtag() {
  // Google reads the arguments object itself, not an array.
  window.dataLayer.push(arguments);
}

function load() {
  loaded = true;
  window.dataLayer = window.dataLayer || [];
  // Visit statistics only: no advertising, no customer details.
  gtag("consent", "default", {
    analytics_storage: "granted",
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
  });
  gtag("js", new Date());
  window.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });

  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtm.js?id=${CONTAINER_ID}`;
  document.head.appendChild(script);
}

function removeAnalyticsCookies() {
  const names = document.cookie.split("; ").map((cookie) => cookie.split("=")[0]);
  for (const name of names.filter((item) => /^_ga(_|$)/.test(item))) {
    for (const domain of ["", "; domain=.jpsmarttechlabs.com"]) {
      document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${domain}`;
    }
  }
}

// Call when the page or the cookie choice changes.
export function updateAnalytics(pathname) {
  if (!LIVE_HOSTS.includes(window.location.hostname)) return;

  const consented = hasConsent("analytics");
  const allowed = consented && !PRIVATE_PATHS.test(pathname);

  // Google's own off switch, for when the script is already on the page.
  window[`ga-disable-${MEASUREMENT_ID}`] = !allowed;

  if (allowed && !loaded) load();
  if (!consented) removeAnalyticsCookies();
}
