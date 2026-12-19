import { FiClock, FiCreditCard, FiInfo, FiNavigation } from "react-icons/fi";

import Card from "../ui/Card";
import TripMapView from "./TripMapView";
import { ESTIMATE_DISCLAIMER } from "../../data/destinations";
import { formatCurrency } from "../../utils/formatCurrency";
import {
  MODE_LABELS,
  formatTravelTime,
  canEstimateRoute,
  getPlaceName,
  getStartDestinationId,
  getTripRoute,
} from "../../utils/routeUtils";
import { isGeo } from "../../utils/startLocation";
import useDestinations from "../../hooks/useDestinations";
import classNames from "../../utils/classNames";
import useT from "../../hooks/useT";

const isRoad = (segment) => segment.mode !== "flight";

// Distances are shown for road travel only. The distance stored for a flight
// is the road distance of the same pair, so showing it next to a flight
// would be misleading.
function describeLeg(leg) {
  const modes = [...new Set(leg.segments.map((segment) => MODE_LABELS[segment.mode]))].join(" + ");
  const via = leg.segments.length > 1 ? getPlaceName(leg.segments[0].to) : "";
  const roadKm = leg.segments
    .filter(isRoad)
    .reduce((sum, segment) => sum + segment.distanceKm, 0);

  return { modes, via, roadKm };
}

function LegDetails({ leg }) {
  if (leg.segments.length === 0) {
    return (
      <p className="route__leg-empty">
        {leg.fromId === leg.toId
          ? "No travel needed: same place."
          : "A route estimate is not available for this pair of places."}
      </p>
    );
  }

  const { modes, via, roadKm } = describeLeg(leg);

  return (
    <ul className="route__leg-details">
      <li>
        <FiNavigation size={14} aria-hidden="true" />
        {modes}
        {via && ` via ${via}`}
      </li>
      <li>
        <FiClock size={14} aria-hidden="true" />
        About {formatTravelTime(leg.hours)}
      </li>
      {roadKm > 0 && <li>About {roadKm} km by road</li>}
      <li>
        <FiCreditCard size={14} aria-hidden="true" />
        {formatCurrency(leg.costPerPerson)} per adult
      </li>
    </ul>
  );
}

/**
 * Route overview: a real map of the route (OpenStreetMap), then the order of
 * stops and the estimated time, cost and road distance of each leg between
 * cities. The written summary is built from sample estimates, not a live
 * timetable.
 *
 * The route is the trip's saved destination order, from the starting city
 * through every destination and back.
 */
export default function RouteMap({ trip }) {
  const { t } = useT();
  const transport = trip.preferences?.transport || "tourist-bus";
  useDestinations(); // loads every destination, so the route can be worked out for all of them
  const startId = getStartDestinationId(trip.startingLocation);
  const route = canEstimateRoute(trip.startingLocation, trip.destinationIds || [])
    ? getTripRoute(startId, trip.destinationIds || [], transport)
    : { legs: [] };

  if (route.legs.length === 0) {
    return (
      <Card title={t("Route overview")} headingLevel="h2">
        <p className="results-note">{t("This trip has no route to show.")}</p>
      </Card>
    );
  }

  const stops = [...route.legs.map((leg) => leg.fromId), route.legs[route.legs.length - 1].toId];
  const totalRoadKm = route.legs.reduce((sum, leg) => sum + describeLeg(leg).roadKm, 0);
  // Each place once, in travel order: the return to the start is not drawn twice.
  const mapStops = [...new Set(stops)].filter((id) => !isGeo(id)); // the map shows listed places only

  return (
    <Card title={t("Route overview")} headingLevel="h2">
      <div className="alert alert--info" role="note" style={{ marginBottom: "1.5rem" }}>
        <FiInfo className="alert__icon" size={18} aria-hidden="true" />
        <span>{t("The map shows the driving route from OpenStreetMap data. The times, costs and distances in the summary are sample estimates, not a live timetable.")}</span>
      </div>

      <TripMapView stopIds={mapStops} />

      <ol className="route" aria-label={t("Route stops in order")}>
        {stops.map((placeId, index) => {
          const leg = route.legs[index];
          const isFirst = index === 0;
          const isLast = index === stops.length - 1;
          const kind = isFirst ? "Start" : isLast ? "Return" : `Stop ${index}`;

          return (
            <li
              key={`${placeId}-${index}`}
              className={classNames("route__item", isLast && "route__item--end")}
            >
              <span className="route__dot" aria-hidden="true" />
              <div className="route__content">
                <p className="route__stop">
                  <span className="route__stop-kind">{kind}</span>
                  {getPlaceName(placeId)}
                </p>

                {leg && (
                  <div className="route__leg">
                    <p className="route__leg-title">Travel to {getPlaceName(leg.toId)}</p>
                    <LegDetails leg={leg} />
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      <dl className="fact-grid route__totals">
        <div className="fact">
          <span className="fact__icon" aria-hidden="true">
            <FiClock />
          </span>
          <div>
            <dt className="fact__label">{t("Total travel time between cities")}</dt>
            <dd className="fact__value">About {formatTravelTime(route.totalHours)}</dd>
          </div>
        </div>
        <div className="fact">
          <span className="fact__icon" aria-hidden="true">
            <FiCreditCard />
          </span>
          <div>
            <dt className="fact__label">{t("Estimated travel cost")}</dt>
            <dd className="fact__value">
              {formatCurrency(route.totalCostPerPerson)}
              <span className="fact__sub">{t("per adult, whole route")}</span>
            </dd>
          </div>
        </div>
        {totalRoadKm > 0 && (
          <div className="fact">
            <span className="fact__icon" aria-hidden="true">
              <FiNavigation />
            </span>
            <div>
              <dt className="fact__label">{t("Road distance")}</dt>
              <dd className="fact__value">About {totalRoadKm} km</dd>
            </div>
          </div>
        )}
      </dl>

      <ul className="cost-notes">
        <li>{t("Local taxis and rickshaws are in the daily costs, not in these figures.")}</li>
        <li>{ESTIMATE_DISCLAIMER}</li>
      </ul>
    </Card>
  );
}