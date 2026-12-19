// Travel badges for the dashboard. Pure: the same numbers always give the same badges.

/**
 * Each badge: { id, title, hint, earned, have, goal }. `hint` says how to earn it.
 *
 * input: { trips, placesPlanned, provincesPlanned, favoriteCount, completedTrips }
 */
export function getBadges({ trips = 0, placesPlanned = 0, provincesPlanned = 0, favoriteCount = 0, completedTrips = 0 }) {
  const rules = [
    { id: "first-trip", title: "First trip", hint: "Plan your first trip", have: trips, goal: 1 },
    { id: "planner", title: "Trip planner", hint: "Plan 3 trips", have: trips, goal: 3 },
    { id: "explorer", title: "Explorer", hint: "Plan places in 3 provinces", have: provincesPlanned, goal: 3 },
    { id: "five-places", title: "Place collector", hint: "Plan 5 different places", have: placesPlanned, goal: 5 },
    { id: "wish-keeper", title: "Wish keeper", hint: "Save 5 favourite places", have: favoriteCount, goal: 5 },
    { id: "traveller", title: "Trip completed", hint: "Finish a trip", have: completedTrips, goal: 1 },
    { id: "all-nepal", title: "All of Nepal", hint: "Plan places in all 7 provinces", have: provincesPlanned, goal: 7 },
  ];

  return rules.map((rule) => ({ ...rule, have: Math.min(rule.have, rule.goal), earned: rule.have >= rule.goal }));
}
