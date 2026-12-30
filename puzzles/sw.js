/* Puzzles offline cache 766ca73fe700 */
const CACHE = "puzzles-766ca73fe700";
const PRECACHE = [
  "./sw.js",
  "./.nojekyll",
  "./app.js",
  "./apple-touch-icon.png",
  "./gallery-aurora.jpg",
  "./gallery-autumn-forest.jpg",
  "./gallery-balloons.jpg",
  "./gallery-blossoms.jpg",
  "./gallery-desert-dunes.jpg",
  "./gallery-lagoon.jpg",
  "./gallery-lavender.jpg",
  "./gallery-meadow.jpg",
  "./gallery-mountain-lake.jpg",
  "./gallery-reef.jpg",
  "./gallery-snow-village.jpg",
  "./gallery-stained-glass.jpg",
  "./gallery-starry-hills.jpg",
  "./gallery-sunset-coast.jpg",
  "./icon-192.png",
  "./icon-512-maskable.png",
  "./icon-512.png",
  "./style.css",
  "./index.html",
  "./manifest.webmanifest"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))),
    ).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(req)
        .then((res) => {
          const copy = res.clone();
          if (res.ok) caches.open(CACHE).then((cache) => cache.put(req, copy));
          return res;
        })
        .catch(() => caches.match("./index.html"));
    }),
  );
});
