import api from "./api";

// Weather for a destination (/api/weather). The server asks Open-Meteo:
// a real forecast for the next 16 days, otherwise the typical weather for
// those dates (the average of earlier years).

/**
 * { destination, mode: "forecast" | "typical", source, from, to, basedOnYears,
 *   summary: { minC, maxC, totalRainMm, rainyDays, rain, advice },
 *   days: [{ date, minC, maxC, rainMm, rainChance, summary }] }
 */
export const fetchDestinationWeather = async (destinationId, from, to, signal) =>
  (await api.get(`/weather/destinations/${encodeURIComponent(destinationId)}`, { params: { from, to }, signal }))
    .data.data;

/**
 * The weather right now at every destination (public, cached by the server for
 * 10 minutes): [{ slug, name, time, tempC, feelsLikeC, humidity, rainMm, windKph, summary, isDay }]
 */
export const fetchCurrentWeather = async () => (await api.get("/weather/current")).data.data;
