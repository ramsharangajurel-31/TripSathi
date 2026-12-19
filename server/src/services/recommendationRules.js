// Destination suggestions, as plain rules (no AI, no learning).
// Pure functions: the same inputs always give the same list, and every
// suggestion carries the reasons it was made, so a traveller can see why.
//
// Points (a higher score ranks first):
//   3  for each interest saved in the profile that the destination offers
//   2  for each interest of the traveller's earlier trips (not already counted)
//   1  daily cost at the saved budget level is at or below the middle of all destinations
//   1  altitude fits the saved intensity (easy: up to 2,500 m, moderate: up to 3,500 m)
//  -3  altitude is above what the saved intensity allows
//   1  the destination is in the favourites
//   0.2 x rating, only to order otherwise equal destinations

export const PROFILE_INTEREST_POINTS = 3;
export const TRIP_INTEREST_POINTS = 2;
export const ALTITUDE_LIMIT_M = Object.freeze({ easy: 2500, moderate: 3500, challenging: Infinity });

const dailyCost = (destination, tier) => {
  const day = destination.costPerDay?.[tier];
  return day ? day.stay + day.food + day.localTransport : null;
};

const median = (numbers) => {
  if (numbers.length === 0) return null;
  const sorted = [...numbers].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

/**
 * destinations  active destinations: { slug, interests, costPerDay, altitudeM, rating }
 * profile       { interests, budgetCategory, intensity } (any may be missing)
 * history       { interests: interests of earlier trips, plannedSlugs }
 * favourites, hidden   arrays of slugs
 * Returns { personalized, items: [{ slug, reasons: [{ type, interests? }] }] }
 */
export function rankDestinations({ destinations = [], profile = {}, history = {}, favourites = [], hidden = [], limit = 6 }) {
  const profileInterests = new Set(profile.interests ?? []);
  const tripInterests = new Set((history.interests ?? []).filter((id) => !profileInterests.has(id)));
  const planned = new Set(history.plannedSlugs ?? []);
  const hiddenSet = new Set(hidden);
  const favouriteSet = new Set(favourites);
  const tier = profile.budgetCategory;
  const ceiling = ALTITUDE_LIMIT_M[profile.intensity];

  const candidates = destinations.filter((item) => !planned.has(item.slug) && !hiddenSet.has(item.slug));
  const middleCost = tier ? median(destinations.map((item) => dailyCost(item, tier)).filter((value) => value !== null)) : null;

  const signals = profileInterests.size > 0 || tripInterests.size > 0 || favouriteSet.size > 0 || Boolean(tier) || ceiling !== undefined;

  const scored = candidates.map((item) => {
    const reasons = [];
    let score = 0;

    const fromProfile = (item.interests ?? []).filter((id) => profileInterests.has(id));
    if (fromProfile.length > 0) {
      score += PROFILE_INTEREST_POINTS * fromProfile.length;
      reasons.push({ type: "interest", interests: fromProfile });
    }

    const fromTrips = (item.interests ?? []).filter((id) => tripInterests.has(id));
    if (fromTrips.length > 0) {
      score += TRIP_INTEREST_POINTS * fromTrips.length;
      reasons.push({ type: "trip-interest", interests: fromTrips });
    }

    if (middleCost !== null) {
      const cost = dailyCost(item, tier);
      if (cost !== null && cost <= middleCost) {
        score += 1;
        reasons.push({ type: "budget" });
      }
    }

    if (ceiling !== undefined && Number.isFinite(ceiling)) {
      if ((item.altitudeM ?? 0) <= ceiling) {
        score += 1;
        reasons.push({ type: "intensity" });
      } else {
        score -= 3;
      }
    }

    if (favouriteSet.has(item.slug)) {
      score += 1;
      reasons.push({ type: "favorite" });
    }

    return { slug: item.slug, score: score + 0.2 * (item.rating ?? 0), reasons };
  });

  scored.sort((a, b) => b.score - a.score || a.slug.localeCompare(b.slug));

  return {
    personalized: signals,
    items: scored.slice(0, limit).map(({ slug, reasons }) => ({ slug, reasons })),
  };
}
