import { HttpError } from "../../utils/httpError.js";

// Reads daily weather from Open-Meteo (https://open-meteo.com). It needs no
// account or key. The free service is for non-commercial use: read its terms
// before this site earns money, and credit it (the response says "Open-Meteo").
//
//   forecast  the next 16 days
//   archive   past days (used for "typical for these dates")

const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const ARCHIVE_URL = "https://archive-api.open-meteo.com/v1/archive";
const TIMEOUT_MS = 8000;

export const unavailable = (reason) =>
  new HttpError(502, "WEATHER_UNAVAILABLE", "The weather service is not answering right now. Please try again later.", {
    reason,
  });

// WMO weather codes, in plain words.
const CODES = [
  [[0], "Clear sky"],
  [[1, 2], "Mostly clear"],
  [[3], "Cloudy"],
  [[45, 48], "Fog"],
  [[51, 53, 55, 56, 57], "Drizzle"],
  [[61, 63, 80, 81], "Rain"],
  [[65, 66, 67, 82], "Heavy rain"],
  [[71, 73, 75, 77, 85, 86], "Snow"],
  [[95, 96, 99], "Thunderstorms"],
];

export function describeCode(code) {
  const found = CODES.find(([codes]) => codes.includes(code));
  return found ? found[1] : "Mixed conditions";
}

// Rain codes: drizzle, rain, freezing rain and showers.
const RAIN_CODES = new Set([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82]);
const DRY_ENOUGH_MM = 0.2;

/**
 * The label for conditions RIGHT NOW. On humid, foggy nights the model often
 * reports a drizzle or rain code while almost nothing is falling, so a rain
 * label is only used when at least 0.2 mm is actually falling.
 */
export function describeCurrent(code, rainMm) {
  if (RAIN_CODES.has(code) && (rainMm ?? 0) < DRY_ENOUGH_MM) return "Damp, overcast";
  return describeCode(code);
}

const number = (value) => (typeof value === "number" && Number.isFinite(value) ? value : null);

/**
 * Daily values for one date range:
 *   [{ date, minC, maxC, rainMm, rainChance, code }]
 * Days the service has no temperatures for are left out.
 */
export async function fetchDaily({ kind, latitude, longitude, elevation, from, to }) {
  const url = new URL(kind === "forecast" ? FORECAST_URL : ARCHIVE_URL);
  const daily =
    kind === "forecast"
      ? "temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,weather_code,wind_gusts_10m_max,snowfall_sum"
      : "temperature_2m_max,temperature_2m_min,precipitation_sum";

  url.searchParams.set("latitude", String(latitude));
  url.searchParams.set("longitude", String(longitude));
  if (Number.isFinite(elevation)) url.searchParams.set("elevation", String(elevation));
  url.searchParams.set("daily", daily);
  url.searchParams.set("timezone", "Asia/Kathmandu");
  url.searchParams.set("start_date", from);
  url.searchParams.set("end_date", to);

  let body;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), headers: { Accept: "application/json" } });
    if (!response.ok) throw unavailable(`HTTP ${response.status}`);
    body = await response.json();
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw unavailable(error?.name === "TimeoutError" ? "timeout" : "network");
  }

  const times = body?.daily?.time;
  if (!Array.isArray(times)) throw unavailable("unexpected answer");

  const days = [];
  times.forEach((date, index) => {
    const minC = number(body.daily.temperature_2m_min?.[index]);
    const maxC = number(body.daily.temperature_2m_max?.[index]);
    if (minC === null || maxC === null) return;

    days.push({
      date,
      minC,
      maxC,
      rainMm: number(body.daily.precipitation_sum?.[index]) ?? 0,
      rainChance: number(body.daily.precipitation_probability_max?.[index]),
      code: number(body.daily.weather_code?.[index]),
      windGustKph: number(body.daily.wind_gusts_10m_max?.[index]),
      snowCm: number(body.daily.snowfall_sum?.[index]),
    });
  });

  return days;
}

/**
 * The weather right now for several places in ONE request.
 *   points: [{ latitude, longitude, elevation }]
 * Returns one item per point, in the same order (null when the service has
 * no answer for it): { time, tempC, feelsLikeC, humidity, rainMm, windKph, code, isDay }
 */
export async function fetchCurrent(points) {
  const url = new URL(FORECAST_URL);
  url.searchParams.set("latitude", points.map((point) => point.latitude).join(","));
  url.searchParams.set("longitude", points.map((point) => point.longitude).join(","));
  // Every destination has an altitude. Without one for ALL of them, the service picks its own.
  if (points.every((point) => Number.isFinite(point.elevation))) {
    url.searchParams.set("elevation", points.map((point) => point.elevation).join(","));
  }
  url.searchParams.set(
    "current",
    "temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,wind_speed_10m,is_day"
  );
  url.searchParams.set("timezone", "Asia/Kathmandu");

  let body;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), headers: { Accept: "application/json" } });
    if (!response.ok) throw unavailable(`HTTP ${response.status}`);
    body = await response.json();
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw unavailable(error?.name === "TimeoutError" ? "timeout" : "network");
  }

  // One place answers with an object, several with a list.
  const answers = Array.isArray(body) ? body : [body];
  if (answers.length !== points.length) throw unavailable("unexpected answer");

  return answers.map((answer) => {
    const now = answer?.current;
    if (!now || number(now.temperature_2m) === null) return null;

    return {
      time: now.time ?? null,
      tempC: now.temperature_2m,
      feelsLikeC: number(now.apparent_temperature),
      humidity: number(now.relative_humidity_2m),
      rainMm: number(now.precipitation) ?? 0,
      windKph: number(now.wind_speed_10m),
      code: number(now.weather_code),
      isDay: now.is_day === 1,
    };
  });
}
