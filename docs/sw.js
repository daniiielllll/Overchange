const CACHE = "overcharge-pwa-v73";
// Large label-reading files: kept across app updates. Raise the number when they change.
const VENDOR = "overcharge-vendor-v1";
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
  "./js/changelog.js",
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
  "./js/main.js",
  "./idb.js"
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE && k !== VENDOR).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (e) => {
  // other sites (Open Food Facts) go straight to the network
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  if (e.request.url.includes("/vendor/tesseract/")) {
    e.respondWith(
      caches.open(VENDOR).then(async (c) => {
        const hit = await c.match(e.request);
        if (hit) return hit;
        const res = await fetch(e.request);
        if (res.ok) c.put(e.request, res.clone()).catch(() => {});
        return res;
      }),
    );
    return;
  }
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
  const actions = (d.replies || "").split(",").filter(Boolean).slice(0, 2).map((r) => ({ action: r.split(":")[0], title: r.split(":")[1] }));
  e.waitUntil(self.registration.showNotification(d.title || "Overcharge", { body: d.body, icon: "./icon-512.png", data: d, actions }));
});
const openApp = () => clients.matchAll({ type: "window" }).then((w) => (w[0] ? (w[0].postMessage("friends"), w[0].focus()) : clients.openWindow("./?open=friends")));
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const d = e.notification.data || {};
  if (!e.action) return e.waitUntil(d.type == "streak" ? clients.openWindow("./") : openApp());
  e.waitUntil(
    fetch(d.url, { method: "POST", body: JSON.stringify({ type: "reply", ping: d.ping, user: d.user, sig: d.sig, reply: e.action }) })
      .then((r) => { if (!r.ok) throw new Error(); })
      .catch(() => self.registration.showNotification("Overcharge", { body: d.fail || "Reply not sent. Open the app." })),
  );
});
