import { useEffect, useRef } from "react";
import L from "leaflet";
import { NEPAL_BOUNDS, addNepalBasemap, lockMinZoomToNepal } from "../../utils/mapStyle";
import "leaflet/dist/leaflet.css";
import "../trip/tripMap.css";


/**
 * A map of the destinations that match the Explore Nepal filters.
 * Loaded on demand by the Explore Nepal page.
 *
 * Props
 *  places  [{ slug, name, province, district, tagline, latitude, longitude }]
 *  onOpen  function(slug): a pin's "View details" link was chosen
 */
export default function ResultsMap({ places, onOpen }) {
  const containerRef = useRef(null);
  const openRef = useRef(onOpen);

  useEffect(() => {
    openRef.current = onOpen;
  });

  useEffect(() => {
    const map = L.map(containerRef.current, { scrollWheelZoom: false });
    addNepalBasemap(map);

    const points = [];

    places.forEach((place) => {
      // Text nodes only: a name can never be read as HTML.
      const box = document.createElement("div");
      const name = document.createElement("strong");
      name.textContent = place.name;
      box.append(name);

      const where = [place.district, place.province].filter(Boolean).join(", ");
      [where, place.tagline].filter(Boolean).forEach((line) => {
        const row = document.createElement("div");
        row.textContent = line;
        box.append(row);
      });

      const link = document.createElement("a");
      link.href = `/destinations/${encodeURIComponent(place.slug)}`;
      link.textContent = "View details";
      link.style.display = "block";
      link.addEventListener("click", (event) => {
        event.preventDefault();
        openRef.current(place.slug);
      });
      box.append(link);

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
        .bindPopup(box);
      points.push([place.latitude, place.longitude]);
    });

    if (points.length > 1) map.fitBounds(points, { padding: [30, 30], maxZoom: 11 });
    else if (points.length === 1) map.setView(points[0], 10);
    else map.fitBounds(NEPAL_BOUNDS);
    lockMinZoomToNepal(map);

    return () => map.remove();
  }, [places]);

  return (
    <div
      ref={containerRef}
      className="trip-map trip-map--results"
      role="region"
      aria-label={`Map of ${places.length} destinations`}
    />
  );
}
