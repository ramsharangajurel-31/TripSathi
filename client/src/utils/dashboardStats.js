// Small numbers for the dashboard. Pure functions, no network.

export const PROVINCES = ["koshi", "madhesh", "bagmati", "gandaki", "lumbini", "karnali", "sudurpashchim"];

const provinceKey = (name) => {
  const text = String(name || "").toLowerCase();
  return PROVINCES.find((key) => text.includes(key)) ?? null;
};

/** The provinces that the user's trips visit, as keys of PROVINCES. */
export function getProvincesPlanned(trips = [], destinations = []) {
  const byId = new Map(destinations.map((destination) => [destination.id, destination]));
  const found = new Set();

  for (const trip of trips) {
    for (const id of trip.destinationIds || []) {
      const key = provinceKey(byId.get(id)?.province);
      if (key) found.add(key);
    }
  }
  return found;
}

/** The distinct places the user's trips visit. */
export const countPlacesPlanned = (trips = []) => new Set(trips.flatMap((trip) => trip.destinationIds || [])).size;

/**
 * What to show as "the next trip": the one in progress, else the one leaving
 * soonest. Returns { trip, state: "ongoing" | "upcoming", days } or null.
 * `days` is the days until it starts (upcoming) or the day number it is on (ongoing).
 */
export function pickNextTrip(trips = [], today, diffInDays) {
  const open = trips.filter((trip) => trip.returnDate >= today).sort((a, b) => a.departureDate.localeCompare(b.departureDate));
  const trip = open.find((item) => item.departureDate <= today) ?? open[0];
  if (!trip) return null;

  return trip.departureDate <= today
    ? { trip, state: "ongoing", days: diffInDays(trip.departureDate, today) + 1 }
    : { trip, state: "upcoming", days: diffInDays(today, trip.departureDate) };
}

/** How many different places the trips visit in each province: Map of province key to number. */
export function getProvinceCounts(trips = [], destinations = []) {
  const byId = new Map(destinations.map((destination) => [destination.id, destination]));
  const seen = new Map(PROVINCES.map((key) => [key, new Set()]));

  for (const trip of trips) {
    for (const id of trip.destinationIds || []) {
      const key = provinceKey(byId.get(id)?.province);
      if (key) seen.get(key).add(id);
    }
  }
  return new Map([...seen].map(([key, ids]) => [key, ids.size]));
}
