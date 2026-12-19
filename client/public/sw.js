// TripSathi service worker (Phase 13). Deliberately small.
//
// What it does:
//  - keeps the app shell, so the site opens without internet
//  - keeps the built files (/assets/...) and images after they were used once
//  - keeps a READ-ONLY copy of each trip page you open (GET /api/trips/<id>),
//    and uses it only when the network fails; the answer is marked with the
//    header "x-tripsathi-offline-copy" so the page can say it is a saved copy
// What it does NOT do:
//  - no offline editing and no syncing: every other /api call goes to the
//    network and fails offline (the weather, maps and assistant need internet)
//  - it never touches sign-in calls
// The saved trips are deleted when the person signs out (see utils/offline.js).

const SHELL = "tripsathi-shell-v1";
const ASSETS = "tripsathi-assets-v1";
const TRIPS = "tripsathi-trips-v1";
const KEEP = [SHELL, ASSETS, TRIPS];

const TRIP_URL = /^\/api\/trips\/[A-Za-z0-9]+$/;
const STATIC_URL = /^\/(assets\/|images\/|icon-\d+\.png$|manifest\.webmanifest$)/;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(SHELL).then((cache) => cache.addAll(["/", "/manifest.webmanifest"])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => !KEEP.includes(name)).map((name) => caches.delete(name))))
      .then(() => self.clients.claim())
  );
});

async function networkFirstTrip(request) {
  const cache = await caches.open(TRIPS);
  try {
    const response = await fetch(request);
    if (response.ok) await cache.put(request.url, response.clone());
    return response;
  } catch {
    const saved = await cache.match(request.url);
    if (!saved) throw new Error("offline");
    const headers = new Headers(saved.headers);
    headers.set("x-tripsathi-offline-copy", "1");
    return new Response(await saved.blob(), { status: 200, headers });
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(ASSETS);
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
}

async function pageWithFallback(request) {
  try {
    const response = await fetch(request);
    if (response.ok) (await caches.open(SHELL)).put("/", response.clone());
    return response;
  } catch {
    return (await caches.match("/")) || Response.error();
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (TRIP_URL.test(url.pathname)) return event.respondWith(networkFirstTrip(request));
  if (url.pathname.startsWith("/api/")) return; // everything else: network only
  if (request.mode === "navigate") return event.respondWith(pageWithFallback(request));
  if (STATIC_URL.test(url.pathname)) return event.respondWith(cacheFirst(request));
});
