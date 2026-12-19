import { Suspense, lazy } from "react";

import useServerQuery from "../../hooks/useServerQuery";
import { fetchTripRoute } from "../../services/mapsApi";
import useT from "../../hooks/useT";

// The map library is large, so it is only loaded when a trip page needs it.
const TripMap = lazy(() => import("./TripMap"));

/**
 * The real map of a trip's route, with its loading and failure states.
 * Props: stopIds, the destination slugs in travel order (no repeats).
 *
 * If the map cannot be shown, the page keeps working: the written route
 * summary does not depend on it.
 */
export default function TripMapView({ stopIds }) {
  const { t } = useT();
  const key = stopIds.join(",");
  const { data, error } = useServerQuery(key, (signal) => fetchTripRoute(stopIds, signal), {
    enabled: stopIds.length > 0,
  });

  if (stopIds.length === 0) return null;

  if (!data) {
    return error ? (
      <p className="results-note no-print">{t("The map is not available right now. The route summary below still applies.")}</p>
    ) : (
      <div className="trip-map trip-map--loading no-print" role="status">{t("Loading map...")}</div>
    );
  }

  const hasStraightLeg = data.legs.some((leg) => leg.source === "straight");

  return (
    <>
      <Suspense
        fallback={
          <div className="trip-map trip-map--loading no-print" role="status">{t("Loading map...")}</div>
        }
      >
        <TripMap stops={data.stops} legs={data.legs} />
      </Suspense>

      {hasStraightLeg && (
        <p className="results-note no-print">{t("Dashed lines are straight lines: the road route could not be loaded for that part of the trip.")}</p>
      )}
    </>
  );
}
