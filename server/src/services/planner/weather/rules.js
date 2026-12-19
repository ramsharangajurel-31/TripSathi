// Rates forecast days for outdoor activities. Pure: no network.
//
// A forecast day: { date, minC, maxC, rainMm, rainChance, code, windGustKph, snowCm }
// (any of the last four may be null when the service did not give it).

import { RATINGS, WEATHER_RULES, WEATHER_SENSITIVE_CATEGORIES } from "./constants.js";

const num = (value) => (typeof value === "number" && Number.isFinite(value) ? value : null);

export const isWeatherSensitive = (category) => WEATHER_SENSITIVE_CATEGORIES.includes(category);

/**
 * { rating: "good" | "caution" | "poor", reasons: [text] }
 * The rating is the worst reason. A day with no usable data is "good" with
 * no reasons: missing data is never turned into a warning, and the caller
 * shows when there is no data.
 */
export function rateDay(day) {
  const reasons = [];
  let worst = 0;
  const note = (level, text) => {
    reasons.push(text);
    worst = Math.max(worst, level);
  };

  const rain = num(day.rainMm);
  const chance = num(day.rainChance);
  const rule = WEATHER_RULES;

  if (rain !== null && rain >= rule.rain.poorMm) note(2, `Heavy rain expected (${Math.round(rain)} mm).`);
  else if (rain !== null && rain >= rule.rain.cautionMm) note(1, `Moderate to steady rain expected (${Math.round(rain)} mm).`);
  else if (chance !== null && chance >= rule.rainChance.cautionPercent && rain !== null && rain >= rule.rainChance.minMm) {
    note(1, `Rain is very likely (${chance}% chance).`);
  }

  if (rule.thunderCodes.includes(num(day.code))) note(2, "Thunderstorms are forecast.");

  const gust = num(day.windGustKph);
  if (gust !== null && gust >= rule.gust.poorKph) note(2, `Very strong wind gusts (up to ${Math.round(gust)} km/h).`);
  else if (gust !== null && gust >= rule.gust.cautionKph) note(1, `Strong wind gusts (up to ${Math.round(gust)} km/h).`);

  const snow = num(day.snowCm);
  if (snow !== null && snow >= rule.snow.poorCm) note(2, `Heavy snow expected (${Math.round(snow)} cm).`);
  else if (snow !== null && snow >= rule.snow.cautionCm) note(1, `Snow expected (${Math.round(snow)} cm).`);

  const heat = num(day.maxC);
  if (heat !== null && heat >= rule.heat.poorC) note(2, `Extreme heat (${Math.round(heat)}°C).`);
  else if (heat !== null && heat >= rule.heat.cautionC) note(1, `Very hot (${Math.round(heat)}°C).`);

  return { rating: RATINGS[worst], reasons };
}
