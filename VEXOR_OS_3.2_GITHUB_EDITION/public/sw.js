const CACHE_NAME = "vexor-v2-cache";
const ASSETS = [
  "../index.html",
  "../css/styles.css",
  "../js/app.js",
  "manifest.json",
  "icons/vexor-logo.svg"
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)));
});

self.addEventListener("fetch", (e) => {
  e.respondWith(
    caches.match(e.request).then((res) => res || fetch(e.request))
  );
});
