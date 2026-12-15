// A trip starts from a listed place (by name) or from the traveller's own
// position, stored as "geo:27.7172,85.3240". The server checks and prices it.

const GEO = /^geo:(-?\d{1,2}(?:\.\d{1,6})?),(-?\d{1,3}(?:\.\d{1,6})?)$/;

// A box around Nepal. The server applies the same box.
const BOUNDS = { south: 26.3, north: 30.5, west: 80.0, east: 88.3 };

/** { latitude, longitude } for a "geo:" value, otherwise null. */
export function parseGeo(value) {
  const match = GEO.exec(String(value ?? "").trim().toLowerCase());
  return match ? { latitude: Number(match[1]), longitude: Number(match[2]) } : null;
}

export const isGeo = (value) => parseGeo(value) !== null;

export const toGeo = ({ latitude, longitude }) => `geo:${latitude.toFixed(4)},${longitude.toFixed(4)}`;

export const isInNepal = ({ latitude, longitude }) =>
  latitude >= BOUNDS.south && latitude <= BOUNDS.north && longitude >= BOUNDS.west && longitude <= BOUNDS.east;

/** Straight-line distance in km. */
export function straightLineKm(a, b) {
  const rad = (degrees) => (degrees * Math.PI) / 180;
  const h =
    Math.sin(rad(b.latitude - a.latitude) / 2) ** 2 +
    Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(rad(b.longitude - a.longitude) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** The listed destination nearest to a position: { destination, km }, or null. */
export function nearestDestination(destinations, position) {
  let best = null;
  for (const destination of destinations) {
    if (!destination.point) continue;
    const km = straightLineKm(position, destination.point);
    if (!best || km < best.km) best = { destination, km };
  }
  return best;
}

/** Text for a start: the place name, or "Your location (near Gorkha)". */
export function describeStart(value, destinations = []) {
  const position = parseGeo(value);
  if (!position) return value || "";

  const near = destinations.length > 0 ? nearestDestination(destinations, position) : null;
  return near ? `Your location (near ${near.destination.name})` : "Your location";
}
