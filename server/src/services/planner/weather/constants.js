// ==========================================================================
// TripSathi planner – weather rules
//
// How a forecast day is rated for outdoor activities. Every threshold is here.
//
// Sources and own choices (nothing below is a safety standard):
//  - Rain: the India Meteorological Department daily classes: moderate rain is
//    15.6 to 64.4 mm in 24 hours, heavy rain is 64.5 mm or more. Used here as
//    "caution" and "poor". Nepal's own department uses its own warnings; IMD's
//    classes are a widely published reference.
//  - Wind gusts, snowfall, heat and the rain-chance rule are TripSathi choices,
//    for planning only.
// ==========================================================================

function deepFreeze(value) {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

export const WEATHER_RULES = deepFreeze({
  rain: { cautionMm: 15.6, poorMm: 64.5 },
  // A high chance of rain with at least a light fall (IMD "light": 2.5 mm).
  rainChance: { cautionPercent: 80, minMm: 2.5 },
  // Gusts in km/h.
  gust: { cautionKph: 40, poorKph: 60 },
  // Snowfall in cm per day.
  snow: { cautionCm: 1, poorCm: 10 },
  // Daily maximum, degrees Celsius.
  heat: { cautionC: 35, poorC: 40 },
  // WMO codes for thunderstorms.
  thunderCodes: [95, 96, 99],
});

// Activity categories that are affected by weather (outdoors). Others (culture,
// food, historical, religious, relaxation) can usually go ahead in poor weather.
export const WEATHER_SENSITIVE_CATEGORIES = Object.freeze(["nature", "adventure", "wildlife", "photography", "trekking"]);

export const RATINGS = Object.freeze(["good", "caution", "poor"]);

// Weeks of forecast are less reliable the further ahead they are.
export const FORECAST_NOTE =
  "A forecast is less reliable the further ahead it is, so check again nearer the date. Weather is not included in the cost.";

export const WEATHER_DISCLAIMER =
  "Weather comes from Open-Meteo. The ratings are planning aids from fixed rules, not safety warnings. Mountain weather can change quickly: follow local guides and official forecasts.";

// An in-app alert is created for a trip that starts within this many days.
export const ALERT_WITHIN_DAYS = 7;
