import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "./tripMap.css";

const LINE_COLOR = "#0f766e";
const TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

/**
 * An interactive map of the route: numbered stops joined by the road route.
 * It is loaded on demand (the map library is large), by TripMapView.
 *
 * Props
 *  stops  [{ slug, name, latitude, longitude }] in travel order
 *  legs   [{ from, to, geometry: [[lat, lng], ...], source }]; a "straight"
 *         leg is drawn dashed
 *
 * The map tiles come from OpenStreetMap's public tile server, which is meant
 * for light use and must show the attribution above. For a busy site use a
 * tile provider with a plan.
 */
export default function TripMap({ stops, legs }) {
  const containerRef = useRef(null);

  useEffect(() => {
    const map = L.map(containerRef.current, { scrollWheelZoom: false });
    L.tileLayer(TILES, { maxZoom: 18, attribution: ATTRIBUTION }).addTo(map);

    const points = [];

    legs.forEach((leg) => {
      L.polyline(leg.geometry, {
        color: LINE_COLOR,
        weight: 4,
        opacity: 0.85,
        dashArray: leg.source === "straight" ? "6 8" : undefined,
      }).addTo(map);
      points.push(...leg.geometry);
    });

    stops.forEach((stop, index) => {
      const marker = L.marker([stop.latitude, stop.longitude], {
        title: stop.name,
        icon: L.divIcon({
          className: "trip-map__pin",
          html: `<span>${index + 1}</span>`,
          iconSize: [28, 28],
          iconAnchor: [14, 14],
        }),
      }).addTo(map);

      // Text only: a name can never be read as HTML.
      const label = document.createElement("strong");
      label.textContent = stop.name;
      marker.bindPopup(label);

      points.push([stop.latitude, stop.longitude]);
    });

    if (points.length > 0) map.fitBounds(points, { padding: [30, 30], maxZoom: 11 });

    return () => map.remove();
  }, [stops, legs]);

  return (
    <div
      ref={containerRef}
      className="trip-map no-print"
      role="region"
      aria-label={`Map of your route: ${stops.map((stop) => stop.name).join(", then ")}`}
    />
  );
}
