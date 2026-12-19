// Offline support (Phase 13): see public/sw.js for what is kept and why.

export const OFFLINE_COPY_EVENT = "tripsathi:offline-copy";
const TRIP_CACHE = "tripsathi-trips-v1";

/** Registers the service worker. Only in the production build, where the file is served from the root. */
export function registerOfflineSupport() {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Offline support is optional: the app works without it.
    });
  });
}

/** Deletes the saved trip copies. Called on login, logout and ended sessions, so the next person on this browser sees none. */
export function clearOfflineData() {
  try {
    if ("caches" in window) caches.delete(TRIP_CACHE).catch(() => {});
  } catch {
    // ignore
  }
}

/** Tells the page that a response came from the saved copy. */
export function noteOfflineCopy(headers) {
  if (headers?.["x-tripsathi-offline-copy"]) window.dispatchEvent(new Event(OFFLINE_COPY_EVENT));
}
