import L from "leaflet";

/**
 * One look for every map in TripSathi: a clean, light basemap (CARTO "Positron",
 * built on OpenStreetMap data) with English place names, limited to Nepal.
 *
 * The tiles come from CARTO's public server, which is free for light use and
 * must show the attribution below. For a busy site use a tile provider with a plan.
 */
const TILES = "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png";
const ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>';

/** South-west and north-east corners of Nepal (with a small margin). */
export const NEPAL_BOUNDS = [
  [26.3, 80.0],
  [30.5, 88.3],
];

// How far a visitor can drag the map: just beyond Nepal.
const PAN_LIMIT = [
  [25.7, 79.4],
  [31.0, 88.9],
];

/** Keeps the map inside Nepal. */
export function limitToNepal(map) {
  map.options.maxBoundsViscosity = 0.9;
  map.setMaxBounds(PAN_LIMIT);
}

/** Adds the basemap and keeps the map inside Nepal. */
export function addNepalBasemap(map) {
  L.tileLayer(TILES, {
    subdomains: "abcd",
    maxZoom: 19,
    attribution: ATTRIBUTION,
  }).addTo(map);

  limitToNepal(map);
}

/** Stops zooming out past the point where all of Nepal fits the map's size. */
export function lockMinZoomToNepal(map) {
  const zoom = map.getBoundsZoom(NEPAL_BOUNDS);
  // A map that is still hidden has no size yet: leave the limit alone then.
  if (Number.isFinite(zoom)) map.setMinZoom(Math.max(5, zoom));
}
