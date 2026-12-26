const CACHE = "overchange-pwa-v3";
const ASSETS = [
  "./",
  "./index.html",
  "./app.css",
  "./catalog.json",
  "./manifest.json",
  "./icon-512.png",
  "./js/web-shim.js",
  "./js/calc.js",
  "./js/theme.js",
  "./js/store.js",
  "./js/views.js",
  "./js/form.js",
  "./js/rename.js",
  "./js/scan.js",
  "./js/habits.js",
  "./js/badges.js",
  "./js/backup.js",
  "./js/social.js",
  "./js/screen.js",
  "./js/swipe.js",
  "./js/main.js"
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).catch(() => {}));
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
  if (e.request.method !== "GET") return;
  e.respondWith(
    caches.match(e.request).then((hit) => hit || fetch(e.request).catch(() => caches.match("./index.html")))
  );
});
