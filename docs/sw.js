const CACHE = "overcharge-pwa-v42";
const ASSETS = [
  "./js/pings.js",
  "./js/push.js",
  "./",
  "./index.html",
  "./app.css",
  "./js/i18n.js",
  "./js/packs.js",
  "./js/cloud-config.js",
  "./js/cloud.js",
  "./catalog.json",
  "./manifest.json",
  "./icon-512.png",
  "./vendor/zxing.js",
  "./vendor/qrcode.js",
  "./vendor/pako.js",
  "./vendor/jszip.min.js",
  "./js/web-shim.js",
  "./js/web-backup.js",
  "./js/calc.js",
  "./js/theme.js",
  "./js/schema.js",
  "./js/store.js",
  "./js/views.js",
  "./js/form.js",
  "./js/recent.js",
  "./js/rename.js",
  "./js/scan.js",
  "./js/habits.js",
  "./js/badges.js",
  "./js/backup.js",
  "./js/social.js",
  "./js/screen.js",
  "./js/swipe.js",
  "./js/picker.js",
  "./js/main.js"
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (e) => {
  // other sites (Open Food Facts) go straight to the network
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  // Network first, so updates reach the phone; the saved copy is for offline use
  e.respondWith(
    fetch(e.request, { cache: "no-cache" }).then((res) => {
      if (res.ok && new URL(e.request.url).origin === location.origin) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
      }
      return res;
    }).catch(() => caches.match(e.request).then((hit) => hit || (e.request.mode === "navigate" ? caches.match("./index.html") : Response.error())))
  );
});

self.addEventListener("push", (e) => {
  const d = e.data?.json() || {};
  e.waitUntil(self.registration.showNotification(d.title || "Overcharge", { body: d.body, icon: "./icon-512.png" }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: "window" }).then((w) => (w[0] ? w[0].focus() : clients.openWindow("./"))));
});
