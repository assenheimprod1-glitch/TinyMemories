const STATIC_CACHE = "tiny-memories-static-v2";
const BRANDING = new Set(["/icon-192.png", "/icon-512.png", "/icon-maskable.png", "/favicon-32.png", "/apple-touch-icon.png", "/brand-wordmark.webp", "/journal-cover.webp", "/manifest.webmanifest"]);
self.addEventListener("install", event => {
  event.waitUntil(caches.open(STATIC_CACHE).then(cache => cache.addAll([...BRANDING])).then(() => self.skipWaiting()));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith("tiny-memories-static-") && key !== STATIC_CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || request.mode === "navigate" || url.origin !== self.location.origin || url.search) return;
  if (!BRANDING.has(url.pathname) && !url.pathname.startsWith("/_next/static/")) return;
  event.respondWith(caches.open(STATIC_CACHE).then(async cache => {
    const cached = await cache.match(request);
    if (cached) return cached;
    const response = await fetch(request, { credentials:"omit" });
    if (response.ok) await cache.put(request,response.clone());
    return response;
  }));
});
