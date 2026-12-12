import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "../trip/tripMap.css";

const TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

/**
 * A map of Nepal with one pin per destination. Loaded on demand by ExploreMap.
 *
 * Props
 *  places     [{ slug, name, province, tagline, latitude, longitude }]
 *  getWeather function(slug) -> { tempC, summary } or null. Read when a popup
 *             opens, so the weather shows once it has loaded.
 *  onPlan     function(slug): where the "Plan a trip" link goes
 */
export default function NepalMap({ places, getWeather, onPlan }) {
  const containerRef = useRef(null);
  const weatherRef = useRef(getWeather);
  const planRef = useRef(onPlan);

  useEffect(() => {
    weatherRef.current = getWeather;
    planRef.current = onPlan;
  });

  useEffect(() => {
    const map = L.map(containerRef.current, { scrollWheelZoom: false });
    L.tileLayer(TILES, { maxZoom: 18, attribution: ATTRIBUTION }).addTo(map);

    // Popup content is built from text nodes only: a name can never be read as HTML.
    const buildPopup = (place) => {
      const box = document.createElement("div");

      const title = document.createElement("strong");
      title.textContent = place.name;
      box.append(title);

      const lines = [place.province, place.tagline];
      const weather = weatherRef.current(place.slug);
      if (weather) lines.push(`Now: ${weather.tempC}°C, ${weather.summary.toLowerCase()}`);

      lines.forEach((line) => {
        if (!line) return;
        const paragraph = document.createElement("p");
        paragraph.style.margin = "4px 0 0";
        paragraph.textContent = line;
        box.append(paragraph);
      });

      const link = document.createElement("a");
      link.href = `/dashboard/create-trip?destination=${encodeURIComponent(place.slug)}`;
      link.textContent = "Plan a trip here";
      link.style.display = "inline-block";
      link.style.marginTop = "6px";
      link.addEventListener("click", (event) => {
        event.preventDefault();
        planRef.current(place.slug);
      });
      box.append(link);

      return box;
    };

    const points = places.map((place) => {
      L.marker([place.latitude, place.longitude], {
        title: place.name,
        icon: L.divIcon({
          className: "trip-map__pin",
          html: "<span></span>",
          iconSize: [28, 28],
          iconAnchor: [14, 14],
        }),
      })
        .addTo(map)
        .bindPopup(() => buildPopup(place));

      return [place.latitude, place.longitude];
    });

    if (points.length > 0) map.fitBounds(points, { padding: [30, 30], maxZoom: 9 });

    return () => map.remove();
  }, [places]);

  return (
    <div
      ref={containerRef}
      className="trip-map trip-map--home"
      role="region"
      aria-label={`Map of Nepal with ${places.length} destinations: ${places.map((place) => place.name).join(", ")}`}
    />
  );
}
