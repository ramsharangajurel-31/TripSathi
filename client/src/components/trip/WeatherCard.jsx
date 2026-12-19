import { FiCloudRain, FiMapPin } from "react-icons/fi";

import Badge from "../ui/Badge";
import { formatDate, formatDateRange } from "../../utils/formatDate";
import useT from "../../hooks/useT";

function LiveBody({ live }) {
  const { t } = useT();
  const { summary, days, mode, basedOnYears } = live;
  const isForecast = mode === "forecast";

  return (
    <>
      <p className="weather-card__temp">
        {summary.minC}°C to {summary.maxC}°C
        <span className="weather-card__temp-note">
          {isForecast ? "Forecast for these dates" : `Average of ${[...basedOnYears].reverse().join(", ")}`}
        </span>
      </p>

      <p className="weather-card__summary">
        {summary.rainyDays === 0
          ? "No rain expected"
          : `Rain on ${summary.rainyDays} of ${days.length} ${days.length === 1 ? "day" : "days"}`}
        {summary.totalRainMm > 0 ? ` (about ${summary.totalRainMm} mm in total)` : ""}
      </p>
      <p className="weather-card__advice">{summary.advice}</p>

      <details>
        <summary>{t("Day by day")}</summary>
        <ul className="insights" style={{ marginTop: "0.5rem", marginBottom: 0 }}>
          {days.map((day) => (
            <li key={day.date}>
              {formatDate(day.date)}: {day.minC}° to {day.maxC}°C, {day.summary.toLowerCase()}
              {day.rainMm > 0 ? ` (${day.rainMm} mm)` : ""}
            </li>
          ))}
        </ul>
      </details>
    </>
  );
}

/**
 * One destination's weather card.
 *
 * Props
 *  weather  one item from getTripWeather(trip) in data/weatherSamples.js
 *           (name, dates, and the sample figures used when there is no live data)
 *  live     the server's answer from fetchDestinationWeather(), or null.
 *           "forecast" is a real forecast; "typical" is the average of earlier
 *           years for the same dates. Without it, the card shows the sample
 *           figures and says so, so a sample is never mistaken for a forecast.
 */
export default function WeatherCard({ weather, live = null }) {
  const { t } = useT();
  const { name, startDate, endDate, month, minC, maxC, summary, rain, advice, altitudeM } = weather;

  const rainLevel = live ? live.summary.rain : rain;
  const badge = !live
    ? { variant: "info", label: "Sample data" }
    : live.mode === "forecast"
      ? { variant: "success", label: "Forecast" }
      : { variant: "info", label: "Typical" };

  return (
    <article className="weather-card">
      <header className="weather-card__header">
        <div>
          <h3 className="weather-card__name">{name}</h3>
          <p className="weather-card__dates">{formatDateRange(startDate, endDate)}</p>
        </div>
        <Badge variant={badge.variant}>{t(badge.label)}</Badge>
      </header>

      {live ? (
        <LiveBody live={live} />
      ) : (
        <>
          <p className="weather-card__temp">
            {minC}°C to {maxC}°C
            <span className="weather-card__temp-note">Typical for {month}</span>
          </p>

          <p className="weather-card__summary">{summary}</p>
          <p className="weather-card__advice">{advice}</p>
        </>
      )}

      <div className="weather-card__footer">
        <Badge variant={rainLevel === "High" ? "warning" : "neutral"} icon={<FiCloudRain size={12} />}>
          Rain: {rainLevel}
        </Badge>
        <Badge variant="neutral" icon={<FiMapPin size={12} />}>
          Altitude about {altitudeM} m
        </Badge>
      </div>
    </article>
  );
}
