// ==========================================================================
// TripSathi planner – risk and feasibility constants
//
// Planning heuristics over SAMPLE ESTIMATES. They are not medical advice, not
// a weather forecast and not a live advisory. Every number is here so it can
// be found, tested and changed in one place.
// ==========================================================================

function deepFreeze(value) {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

// Altitude (acclimatisation). Source for the rule of thumb:
//   CDC Yellow Book, "High-Altitude Travel and Altitude Illness", and the
//   Wilderness Medical Society guidelines (Luks et al.): avoid going from low
//   elevation to a sleeping elevation of 2,750 m or more in one day; above
//   3,000 m raise the sleeping elevation by no more than 500 m a night; add a
//   rest night for every 1,000 m gained.
// The planner only knows the HIGHEST point of each destination, not where
// people sleep, so it uses that as a stand-in. This overstates the days needed
// for a destination that is only a high pass. Individuals differ widely.
export const ALTITUDE_RULES = deepFreeze({
  startsAtM: 2750,
  baseDays: 2, // days to reach 2,500 to 3,000 m
  baselineM: 3000,
  maxNightlyGainM: 500,
  restDayPerM: 1000,
  // From this altitude, having fewer than half the days needed is "extreme": infeasible.
  extremeFromM: 4000,
  source: "CDC Yellow Book and Wilderness Medical Society altitude guidance (planning rule of thumb, not medical advice)",
});

export const SEVERITY_ORDER = Object.freeze(["info", "moderate", "high", "severe"]);

// Risk class of a whole trip: the worst item.
export const RISK_CLASSES = Object.freeze(["low", "moderate", "high", "severe"]);

// riskPenalty component value per class (1 is best).
export const RISK_CLASS_VALUE = Object.freeze({ low: 1, moderate: 0.75, high: 0.4, severe: 0 });

export const HAZARD_TYPES = Object.freeze(["monsoon-road", "snow-cold", "flight-weather", "landslide", "other"]);

export const RISK_DISCLAIMER =
  "Risk notes come from general planning rules and draft destination profiles that have not been verified. They are not live advisories, a weather forecast or medical advice. Check current conditions with local authorities before you travel.";

export const MONTH_NAMES = Object.freeze(["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]);
