// Where to ask the weather service about. A destination's own `location`
// (set by an administrator) wins. Until one is set, these well-known points
// for the seeded destinations are used. Each is the town where trips there
// usually stay: [latitude, longitude].

const FALLBACK = {
  kathmandu: [27.7172, 85.324],
  pokhara: [28.2096, 83.9856],
  chitwan: [27.578, 84.5], // Sauraha
  lumbini: [27.4833, 83.276],
  bandipur: [27.939, 84.418],
  mustang: [28.78, 83.723], // Jomsom
  nagarkot: [27.715, 85.52],
  ilam: [26.91, 87.928],
  ghandruk: [28.377, 83.813],
  "everest-region": [27.8069, 86.714], // Namche Bazaar
};

/** { latitude, longitude } for a destination record, or null when nothing is known. */
export function coordinatesFor(destination) {
  // GeoJSON order is [longitude, latitude].
  const point = destination?.location?.coordinates;
  if (Array.isArray(point) && point.length === 2 && point.every(Number.isFinite)) {
    return { latitude: point[1], longitude: point[0] };
  }

  const fallback = FALLBACK[destination?.slug];
  return fallback ? { latitude: fallback[0], longitude: fallback[1] } : null;
}
