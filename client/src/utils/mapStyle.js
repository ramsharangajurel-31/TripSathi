import L from "leaflet";

/**
 * One look for every map in TripSathi: the OpenStreetMap basemap, limited to Nepal.
 *
 * CARTO's free tiles now need an API key (the map showed "API KEY REQUIRED"),
 * so the maps use the OpenStreetMap standard tiles. They are free for light
 * use under the OSM tile usage policy and must show the attribution below.
 * For a busy site, use a tile provider with a plan and change TILES here.
 */
const TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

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
