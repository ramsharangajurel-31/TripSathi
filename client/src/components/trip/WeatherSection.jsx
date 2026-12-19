import { FiInfo } from "react-icons/fi";

import Card from "../ui/Card";
import WeatherCard from "./WeatherCard";
import useServerQuery from "../../hooks/useServerQuery";
import { fetchDestinationWeather } from "../../services/weatherApi";
import { WEATHER_DISCLAIMER, getTripWeather } from "../../data/weatherSamples";
import useT from "../../hooks/useT";

/**
 * Weather section of the results page: one card per destination, for the
 * dates the traveller is there.
 *
 * The server supplies a real forecast (next 16 days) or the typical weather
 * for those dates. If the weather service cannot be reached, or while it is
 * loading, a card shows the built-in sample figures, marked "Sample data".
 */
export default function WeatherSection({ trip }) {
  const { t } = useT();
  const cards = getTripWeather(trip);
  const key = cards.map((card) => `${card.destinationId}|${card.startDate}|${card.endDate}`).join(",");

  // One request per card; a failure only affects that card.
  const { data } = useServerQuery(
    key,
    async (signal) => {
      const answers = await Promise.allSettled(
        cards.map((card) => fetchDestinationWeather(card.destinationId, card.startDate, card.endDate, signal))
      );
      return answers.map((answer) => (answer.status === "fulfilled" ? answer.value : null));
    },
    { enabled: cards.length > 0 }
  );

  if (cards.length === 0) return null;

  const lives = cards.map((_, index) => data?.[index] ?? null);
  const hasForecast = lives.some((live) => live?.mode === "forecast");
  const hasTypical = lives.some((live) => live?.mode === "typical");
  const hasSample = lives.some((live) => !live);

  return (
    <Card title={t("Weather outlook")} headingLevel="h2">
      <div className="alert alert--info" role="note" style={{ marginBottom: "1.5rem" }}>
        <FiInfo className="alert__icon" size={18} aria-hidden="true" />
        <span>
          {hasForecast && "Forecasts come from Open-Meteo and cover the next 16 days. "}
          {hasTypical &&
            "Cards marked Typical show the average of the same dates in earlier years: a guide to the season, not a forecast. "}
          {hasSample && `${WEATHER_DISCLAIMER} `}
          Each card describes the days you are at that destination.
        </span>
      </div>

      <ul className="weather-grid">
        {cards.map((card, index) => (
          <li key={`${card.destinationId}-${card.startDate}`}>
            <WeatherCard weather={card} live={lives[index]} />
          </li>
        ))}
      </ul>
    </Card>
  );
}
