const OFFLINE_CACHE = "bmconnect-offline-v21";
const OFFLINE_PAGE = new URL("./bm-offline.html", self.location).href;
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(OFFLINE_CACHE).then((cache) => cache.add(OFFLINE_PAGE)));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((names) => Promise.all(names
    .filter((name) => name.startsWith("bmconnect-offline-") && name !== OFFLINE_CACHE)
    .map((name) => caches.delete(name)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate" || new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith(fetch(event.request).catch(async () => await caches.match(OFFLINE_PAGE) || Response.error()));
});
