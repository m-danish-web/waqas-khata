const CACHE_NAME = "waqas-khata-shell-v4";
const APP_FILES = [
  "./",
  "./index.html",
  "./areas.html",
  "./shops.html",
  "./udhaar.html",
  "./udhaar-ledger.html",
  "./ledger.html",
  "./reports.html",
  "./settings.html",
  "./committees.html",
  "./style.css",
  "./app.js",
  "./areas.js",
  "./shops.js",
  "./udhaar.js",
  "./udhaar-ledger.js",
  "./ledger.js",
  "./reports.js",
  "./settings.js",
  "./committees.js",
  "./firebase-config.js",
  "./manifest.json",
  "./logo.png",
  "./icon-192.png",
  "./icon-512.png",
  "./apple-touch-icon.png",
  "./NotoNastaliqUrdu-Regular.ttf"
];

const FIREBASE_SDK = [
  "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js",
  "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js",
  "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js"
];
const UI_STYLES = [
  "https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.0/css/all.min.css",
  "https://fonts.googleapis.com/css2?family=Noto+Nastaliq+Urdu:wght@400;700&family=Poppins:wght@400;600;700&display=block"
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(APP_FILES);
    await Promise.all([...FIREBASE_SDK, ...UI_STYLES].map(async (url) => {
      try {
        const response = await fetch(url, { mode: "cors" });
        if (response.ok) await cache.put(url, response);
      } catch (_) {}
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  const isAppAsset = url.origin === self.location.origin;
  const isFirebaseSdk = url.hostname === "www.gstatic.com" &&
    url.pathname.includes("/firebasejs/");
  const isUiAsset = ["cdnjs.cloudflare.com", "fonts.googleapis.com", "fonts.gstatic.com"].includes(url.hostname);

  if (!isAppAsset && !isFirebaseSdk && !isUiAsset) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    if (cached) return cached;

    try {
      const response = await fetch(request);
      if (response && response.ok) await cache.put(request, response.clone());
      return response;
    } catch (error) {
      if (cached) return cached;
      throw error;
    }
  })());
});
