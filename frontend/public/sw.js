// Shows the store's notifications on this device, also when the site is
// closed. It does not cache or change any page.

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data.json();
  } catch {
    // Shown with the general text below.
  }

  event.waitUntil(
    self.registration.showNotification(data.title || "JP Smart Tech Labs", {
      body: data.body || "Open the seller panel to see what is new.",
      icon: "/brand/jp-icon-v3-192.png",
      data: { path: data.path || "/seller/dashboard" },
    })
  );
});

// Opens the page the notification is about. A tab already on that page is
// brought forward; other tabs are left alone, as they may hold unsaved work.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.path || "/", self.location.origin);

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((tabs) => {
      const open = tabs.find((tab) => new URL(tab.url).pathname === url.pathname);
      return open ? open.focus() : self.clients.openWindow(url.href);
    })
  );
});
