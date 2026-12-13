import { useEffect, useRef } from "react";
import L from "leaflet";
import { addNepalBasemap, lockMinZoomToNepal } from "../../utils/mapStyle";
import "leaflet/dist/leaflet.css";
import "../trip/tripMap.css";


const pin = (extraClass) =>
  L.divIcon({
    className: `trip-map__pin ${extraClass}`,
    html: "<span></span>",
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });

/**
 * A map of one destination, with its nearby destinations in grey.
 * Loaded on demand by the destination page.
 *
 * Props
 *  center  { name, latitude, longitude }
 *  others  [{ slug, name, latitude, longitude }]
 *  onOpen  function(slug): a grey pin's "Open" link was chosen
 */
export default function PlaceMap({ center, others = [], onOpen }) {
  const containerRef = useRef(null);
  const openRef = useRef(onOpen);

  useEffect(() => {
    openRef.current = onOpen;
  });

  useEffect(() => {
    const map = L.map(containerRef.current, { scrollWheelZoom: false });
    addNepalBasemap(map);

    const title = document.createElement("strong");
    title.textContent = center.name;
    L.marker([center.latitude, center.longitude], { title: center.name, icon: pin("") })
      .addTo(map)
      .bindPopup(title);

    const points = [[center.latitude, center.longitude]];

    others.forEach((place) => {
      const box = document.createElement("div");
      const name = document.createElement("strong");
      name.textContent = place.name;
      const link = document.createElement("a");
      link.href = `/destinations/${encodeURIComponent(place.slug)}`;
      link.textContent = "Open";
      link.style.display = "block";
      link.addEventListener("click", (event) => {
        event.preventDefault();
        openRef.current(place.slug);
      });
      box.append(name, link);

      L.marker([place.latitude, place.longitude], { title: place.name, icon: pin("trip-map__pin--other") })
        .addTo(map)
        .bindPopup(box);
      points.push([place.latitude, place.longitude]);
    });

    if (points.length > 1) map.fitBounds(points, { padding: [30, 30], maxZoom: 10 });
    else map.setView(points[0], 10);
    lockMinZoomToNepal(map);

    return () => map.remove();
  }, [center, others]);

  return (
    <div
      ref={containerRef}
      className="trip-map trip-map--place"
      role="region"
      aria-label={`Map of ${center.name} and ${others.length} nearby destinations`}
    />
  );
}
