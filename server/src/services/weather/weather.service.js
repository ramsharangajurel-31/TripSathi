import { Destination } from "../../models/index.js";
import { notFound } from "../../utils/httpError.js";
import { addDays, diffInDays, todayISO } from "../planner/dates.js";
import { coordinatesFor } from "./coordinates.js";
import { describeCode, describeCurrent, fetchCurrent, fetchDaily, unavailable } from "./openMeteo.js";

export const FORECAST_DAYS = 16; // today and the 15 days after it
export const TYPICAL_YEARS = 3;
export const MAX_RANGE_DAYS = 31;

const FORECAST_TTL_MS = 30 * 60_000;
const TYPICAL_TTL_MS = 24 * 60 * 60_000;
const CURRENT_TTL_MS = 10 * 60_000;
const MAX_CACHE_ENTRIES = 500;

// ---------- A small in-memory cache ----------
// Weather changes slowly and the free service has limits, so the same answer
// is reused for a while. (One server process; a restart empties it.)

const cache = new Map();

export const clearWeatherCache = () => cache.clear();

function remember(key, value, ttl) {
  if (cache.size >= MAX_CACHE_ENTRIES) cache.delete(cache.keys().next().value);
  cache.set(key, { value, expires: Date.now() + ttl });
}

function recall(key) {
  const entry = cache.get(key);
  if (!entry) return null;
  if (entry.expires <= Date.now()) {
    cache.delete(key);
    return null;
  }
  return entry.value;
}

// ---------- Dates ----------

/** The same calendar date `years` years earlier. 29 February becomes 28 February. */
export function shiftYears(isoDate, years) {
  const [year, month, day] = isoDate.split("-").map(Number);
  const target = year - years;

  let time = Date.UTC(target, month - 1, day);
  if (new Date(time).getUTCMonth() !== month - 1) time = Date.UTC(target, month - 1, day - 1);

  return new Date(time).toISOString().slice(0, 10);
}

/** "forecast" when the whole range is inside the forecast window, otherwise "typical". */
export function chooseMode(from, to, today) {
  const last = addDays(today, FORECAST_DAYS - 1);
  return from >= today && to <= last ? "forecast" : "typical";
}

// ---------- Typical weather: the average of the same dates in earlier years ----------

const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;

export function averageYears(yearsOfDays, from, to) {
  const length = diffInDays(from, to) + 1;
  const days = [];

  for (let index = 0; index < length; index += 1) {
    const samples = yearsOfDays.map((year) => year[index]).filter(Boolean);
    if (samples.length === 0) continue;

    days.push({
      date: addDays(from, index),
      minC: mean(samples.map((day) => day.minC)),
      maxC: mean(samples.map((day) => day.maxC)),
      rainMm: mean(samples.map((day) => day.rainMm)),
      rainChance: null,
      code: null,
      windGustKph: null,
      snowCm: null,
    });
  }
  return days;
}

// ---------- Plain-language summary ----------

const round1 = (value) => Math.round(value * 10) / 10;

function describeDay(day, mode) {
  if (mode === "forecast" && day.code !== null) return describeCode(day.code);
  if (day.rainMm >= 10) return "Often heavy rain";
  if (day.rainMm >= 1) return "Rain likely";
  return "Mostly dry";
}

/** Rain level of a whole stay, from the average rain per day. */
export const rainLevel = (averageMm) => (averageMm >= 6 ? "High" : averageMm >= 1.5 ? "Moderate" : "Low");

export function summarize(days, mode) {
  const minC = Math.round(Math.min(...days.map((day) => day.minC)));
  const maxC = Math.round(Math.max(...days.map((day) => day.maxC)));
  const totalRainMm = round1(days.reduce((sum, day) => sum + day.rainMm, 0));
  const rainyDays = days.filter((day) => day.rainMm >= 1).length;
  const rain = rainLevel(totalRainMm / days.length);

  const advice = [];
  if (rain !== "Low") advice.push("Carry rain gear.");
  if (minC <= 5) advice.push("Bring warm layers for mornings and evenings.");
  if (maxC >= 30) advice.push("Hot afternoons: drink water and use sun protection.");
  if (advice.length === 0) advice.push("Light layers work well.");

  return { minC, maxC, totalRainMm, rainyDays, rain, advice: advice.join(" ") };
}

// ---------- The one public function ----------

async function loadDestination(idOrSlug) {
  const destination = await Destination.findOne({ slug: String(idOrSlug).toLowerCase(), status: "active" });
  if (!destination) throw notFound("Destination not found.", "DESTINATION_NOT_FOUND");
  return destination;
}

/**
 * Weather for one destination over a date range (at most 31 days).
 *
 *   mode "forecast"  a real forecast: the range is within the next 16 days
 *   mode "typical"   the average of the same dates in each of the last 3 years
 *                    (a guide to the season, NOT a forecast)
 */
export async function getDestinationWeather(idOrSlug, { from, to }, { now = Date.now() } = {}) {
  const destination = await loadDestination(idOrSlug);

  const coordinates = coordinatesFor(destination);
  if (!coordinates) {
    throw notFound("This destination has no known location yet, so there is no weather for it.", "NO_LOCATION");
  }

  const mode = chooseMode(from, to, todayISO(now));
  const key = `${mode}|${destination.slug}|${from}|${to}`;

  const cached = recall(key);
  if (cached) return cached;

  const place = { ...coordinates, elevation: destination.altitudeM };
  let days;
  let basedOnYears;

  if (mode === "forecast") {
    days = await fetchDaily({ kind: "forecast", ...place, from, to });
  } else {
    // Dates that are already past or too far ahead use the same dates in earlier years.
    const years = Array.from({ length: TYPICAL_YEARS }, (_, index) => index + 1);
    const results = await Promise.all(
      years.map((back) =>
        fetchDaily({ kind: "archive", ...place, from: shiftYears(from, back), to: shiftYears(to, back) })
      )
    );
    days = averageYears(results, from, to);
    basedOnYears = years.map((back) => Number(shiftYears(from, back).slice(0, 4)));
  }

  if (days.length === 0) throw unavailable("no data for these dates");

  const result = {
    destination: { slug: destination.slug, name: destination.name, altitudeM: destination.altitudeM },
    mode,
    source: "Open-Meteo",
    from,
    to,
    basedOnYears,
    summary: summarize(days, mode),
    days: days.map((day) => ({
      date: day.date,
      minC: Math.round(day.minC),
      maxC: Math.round(day.maxC),
      rainMm: round1(day.rainMm),
      rainChance: day.rainChance,
      code: day.code ?? null,
      windGustKph: day.windGustKph ?? null,
      snowCm: day.snowCm ?? null,
      summary: describeDay(day, mode),
    })),
  };

  remember(key, result, mode === "forecast" ? FORECAST_TTL_MS : TYPICAL_TTL_MS);
  return result;
}

/**
 * The weather right now at every visible destination, from one request to the
 * weather service and kept for 10 minutes:
 *   [{ slug, name, time, tempC, feelsLikeC, humidity, rainMm, windKph, summary, isDay }]
 * A destination the service has no answer for, or with no known location, is left out.
 */
export async function getCurrentWeather() {
  const cached = recall("current");
  if (cached) return cached;

  const destinations = await Destination.find({ status: "active" }).sort({ name: 1 });
  const located = destinations
    .map((destination) => ({ destination, point: coordinatesFor(destination) }))
    .filter((item) => item.point);

  if (located.length === 0) return [];

  const answers = await fetchCurrent(
    located.map(({ destination, point }) => ({ ...point, elevation: destination.altitudeM }))
  );

  const result = located.flatMap(({ destination }, index) => {
    const now = answers[index];
    if (!now) return [];

    return [
      {
        slug: destination.slug,
        name: destination.name,
        time: now.time,
        tempC: Math.round(now.tempC),
        feelsLikeC: now.feelsLikeC === null ? null : Math.round(now.feelsLikeC),
        humidity: now.humidity === null ? null : Math.round(now.humidity),
        rainMm: round1(now.rainMm),
        windKph: now.windKph === null ? null : Math.round(now.windKph),
        summary: now.code === null ? "Mixed conditions" : describeCurrent(now.code, now.rainMm),
        isDay: now.isDay,
      },
    ];
  });

  remember("current", result, CURRENT_TTL_MS);
  return result;
}
