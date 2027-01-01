// Notifications on this phone or computer (Web Push; see public/sw.js).

const isInstalledApp = () =>
  window.matchMedia?.("(display-mode: standalone)").matches || navigator.standalone === true;

// iPadOS calls itself a Mac, but only iPads have a touch screen.
const isAppleMobile = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

// "install": iPhones and iPads allow it only in the Home Screen app.
export const deviceSupport = () => {
  if ("serviceWorker" in navigator && "PushManager" in window && "Notification" in window) return "ok";
  return isAppleMobile() && !isInstalledApp() ? "install" : "unsupported";
};

export const registerWorker = async () => {
  await navigator.serviceWorker.register("/sw.js");
  return navigator.serviceWorker.ready;
};

export const toKeyBytes = (key) => {
  const base64 = key.replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
};

// This browser's subscription, without creating anything.
export const currentSubscription = async () => {
  if (deviceSupport() !== "ok") return null;
  const registration = await navigator.serviceWorker.getRegistration("/");
  return (await registration?.pushManager.getSubscription()) || null;
};

// On logout: this device stops getting the store's notifications. The
// server drops it the next time it tries to send.
export const stopDeviceNotifications = async () => {
  try {
    await (await currentSubscription())?.unsubscribe();
  } catch {
    // Logging out must work anyway.
  }
};
