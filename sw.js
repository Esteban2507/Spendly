// Service Worker - Spendly (PWA Offline Cache con ES Modules y Caché de Terceros)
// Versionado: spendly-v11 (App Shell) y spendly-vendor-v1 (CDNs Tesseract.js / PDF.js)

const APP_CACHE = "spendly-v11";
const VENDOR_CACHE = "spendly-vendor-v1";

const APP_SHELL = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./css/styles.css",
  "./js/app.js",
  "./js/core/state.js",
  "./js/core/storage.js",
  "./js/core/recurring.js",
  "./js/core/chart.js",
  "./js/scanner/parser.js",
  "./js/scanner/scanner.js",
  "./js/ui/toast.js",
  "./js/ui/theme.js",
  "./js/views/summary.js",
  "./js/views/movements.js",
  "./js/views/recurring.js",
  "./js/views/settings.js",
  "./assets/brand/spendly-header-logo.png",
  "./assets/icons/app-icon-512.png",
  "./assets/icons/icon-512.png",
  "./assets/icons/icon-192.png",
  "./assets/icons/icon-180.png",
  "./assets/icons/apple-touch-icon.png",
  "./assets/icons/favicon.ico"
];

// Hosts CDN de Tesseract y PDF.js para estrategia Cache-first
const VENDOR_HOSTS = [
  "cdn.jsdelivr.net",
  "cdnjs.cloudflare.com",
  "tessdata.projectnaptha.com"
];

function isVendorRequest(url) {
  try {
    const parsed = new URL(url);
    return VENDOR_HOSTS.some((host) => parsed.hostname.includes(host));
  } catch (e) {
    return false;
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(APP_CACHE)
      .then((cache) =>
        cache.addAll(
          APP_SHELL.map((path) =>
            new Request(new URL(path, self.registration.scope), { cache: "reload" })
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== APP_CACHE && key !== VENDOR_CACHE)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;

  // Ignorar peticiones que no sean GET o no comiencen por http
  if (request.method !== "GET" || !request.url.startsWith("http")) {
    return;
  }

  // 1. Estrategia Cache-first para CDNs y binarios de Tesseract / PDF.js
  if (isVendorRequest(request.url)) {
    event.respondWith(
      caches.open(VENDOR_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        try {
          const response = await fetch(request);
          if (response && (response.ok || response.type === "opaque")) {
            cache.put(request, response.clone());
          }
          return response;
        } catch (err) {
          return cached || Response.error();
        }
      })
    );
    return;
  }

  // 2. Estrategia Network-first con fallback a caché para recursos de la App
  if (request.url.startsWith(self.registration.scope)) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const clone = response.clone();
            caches.open(APP_CACHE).then((cache) => cache.put(request, clone)).catch(() => {});
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(APP_CACHE);
          const cached = await cache.match(request);
          if (cached) return cached;

          // Fallback a ./index.html para peticiones de navegación SPA
          if (request.mode === "navigate") {
            const fallback =
              (await cache.match(new URL("./index.html", self.registration.scope).href)) ||
              (await cache.match("./index.html"));
            if (fallback) return fallback;
          }

          return Response.error();
        })
    );
  }
});
