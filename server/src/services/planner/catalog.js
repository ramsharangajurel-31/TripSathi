/**
 * The planner never touches the database. It works on a catalog:
 *
 *   destinations  [{ slug, name, altitudeM, recommendedDays, interests,
 *                    costPerDay: { budget|standard|premium: { stay, food, localTransport } },
 *                    fromKathmandu: { distanceKm, hours, mode },
 *                    point: { latitude, longitude } or null (optional) }]
 *   protectedAreas [{ slug, name, category, fees: { nepali, saarc, foreigner },
 *                    childFreeBelowAge, destinations: [slug], verificationStatus,
 *                    checkedOn, sourceName }]   (optional)
 *   routeLegs     [{ from, to (alphabetical), mode: "road" | "flight", distanceKm,
 *                    fare?, hours?, verificationStatus, confidence }]   (optional)
 *   riskProfiles  [{ destination (slug), remote, flightDependent, closedMonths[1-12], closedNote,
 *                    hazards: [{ type, months[], severity, note }], permits: [{ name, restricted, note }],
 *                    verificationStatus }]   (optional)
 *   activities    [{ id, destination (a destination slug), name, category,
 *                    durationHours, costPerPerson, intensity, bestTime,
 *                    seasonalAvailability }]
 *
 * It comes from the database (catalogLoader.js) or from test data.
 */
export function createCatalog({ destinations = [], activities = [], protectedAreas = [], routeLegs = [], riskProfiles = [] } = {}) {
  const destinationBySlug = new Map(destinations.map((item) => [item.slug, item]));
  const activityById = new Map(activities.map((item) => [item.id, item]));
  const legKey = (a, b, mode) => `${[a, b].sort().join("|")}|${mode}`;
  const riskBySlug = new Map(riskProfiles.map((item) => [item.destination, item]));
  const legByKey = new Map(routeLegs.map((item) => [legKey(item.from, item.to, item.mode), item]));

  const activitiesByDestination = new Map();
  for (const activity of activities) {
    if (!activitiesByDestination.has(activity.destination)) {
      activitiesByDestination.set(activity.destination, []);
    }
    activitiesByDestination.get(activity.destination).push(activity);
  }

  return {
    destinations,
    activities,
    protectedAreas,
    routeLegs,
    riskProfiles,
    // The risk profile of a destination, or null when none exists.
    getRiskProfile: (slug) => riskBySlug.get(slug) ?? null,
    // A stored leg between two places, or null: the planner then uses its built-in estimates.
    getStoredLeg: (a, b, mode) => legByKey.get(legKey(a, b, mode)) ?? null,
    getDestination: (slug) => destinationBySlug.get(slug) ?? null,
    getActivity: (id) => activityById.get(id) ?? null,
    // A copy, so callers can sort or change the list without touching the catalog.
    getActivitiesByDestination: (slug) => [...(activitiesByDestination.get(slug) ?? [])],
    getPlaceName: (slug) => (/^geo:/.test(slug) ? "Your location" : destinationBySlug.get(slug)?.name ?? slug),
  };
}