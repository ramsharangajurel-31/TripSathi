import { useCallback } from "react";

import useResource from "./useResource";
import { fetchCurrentWeather } from "../services/weatherApi";
import { createResource } from "../services/resource";

const currentWeatherResource = createResource(fetchCurrentWeather);

/**
 * The weather right now, shared by every component on the page (one request).
 *   const { getFor } = useCurrentWeather();
 *   getFor("pokhara") -> { tempC, summary, ... } or null
 * It is null while loading, and also when the weather service is not
 * answering: the screens simply show nothing extra then.
 */
export default function useCurrentWeather() {
  const { data } = useResource(currentWeatherResource);

  const getFor = useCallback((slug) => data.find((item) => item.slug === slug) || null, [data]);
  return { getFor };
}
