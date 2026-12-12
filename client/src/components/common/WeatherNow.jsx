import { FiCloud } from "react-icons/fi";

import useCurrentWeather from "../../hooks/useCurrentWeather";

/**
 * "Now: 18°C, Mostly clear" for one destination. Shows nothing while the
 * weather loads, or if the weather service cannot be reached.
 *
 * Props
 *  destinationId  the destination's slug ("pokhara")
 *  className      class of the wrapping element
 */
export default function WeatherNow({ destinationId, className = "option-card__meta" }) {
  const { getFor } = useCurrentWeather();
  const now = getFor(destinationId);

  if (!now) return null;

  const details = [
    now.feelsLikeC !== null && `Feels like ${now.feelsLikeC}°C`,
    now.humidity !== null && `Humidity ${now.humidity}%`,
    now.windKph !== null && `Wind ${now.windKph} km/h`,
    now.rainMm > 0 && `Rain ${now.rainMm} mm`,
  ].filter(Boolean);

  return (
    <span className={className} title={`${details.join(", ")}. Updated every 10 minutes.`}>
      <FiCloud size={14} aria-hidden="true" /> Now: {now.tempC}°C, {now.summary.toLowerCase()}
    </span>
  );
}
