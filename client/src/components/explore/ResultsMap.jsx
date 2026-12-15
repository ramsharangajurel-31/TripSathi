import { useEffect, useRef } from "react";
import L from "leaflet";
import { NEPAL_BOUNDS, limitToNepal, lockMinZoomToNepal } from "../../utils/mapStyle";
import { BOUNDARY_CREDIT, addProvinceLayer } from "./provinceLayer";
import "leaflet/dist/leaflet.css";
import "../trip/tripMap.css";


/**
 * A map of the destinations that match the Explore Nepal filters.
 * Loaded on demand by the Explore Nepal page.
 *
 * Props
 *  places  [{ slug, name, province, district, tagline, latitude, longitude }]
 *  onOpen  function(slug): a pin's "View details" link was chosen
 *  activeProvince  name of the province being filtered, or ""
 *  onProvince      function(name): a province was clicked
 */
export default function ResultsMap({ places, onOpen, activeProvince = "", onProvince }) {
  const containerRef = useRef(null);
  const openRef = useRef(onOpen);
  const provinceRef = useRef(onProvince);

  useEffect(() => {
    openRef.current = onOpen;
    provinceRef.current = onProvince;
  });

  useEffect(() => {
    const map = L.map(containerRef.current, {
      scrollWheelZoom: false,
      attributionControl: false,
      zoomSnap: 0.25,
      maxZoom: 10,
    });
    L.control.attribution({ prefix: false }).addAttribution(BOUNDARY_CREDIT).addTo(map);
    limitToNepal(map);
    const provinces = addProvinceLayer(map, {
      active: activeProvince,
      onSelect: (name) => provinceRef.current?.(name),
    });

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

    // The chosen province fills the map; otherwise all of Nepal does.
    const focus = activeProvince ? provinces.boundsOf(activeProvince) : null;
    map.fitBounds(focus ?? NEPAL_BOUNDS, { padding: [20, 20] });
    lockMinZoomToNepal(map);

    return () => map.remove();
  }, [places, activeProvince]);

  return (
    <div
      ref={containerRef}
      className="trip-map trip-map--results trip-map--vector"
      role="region"
      aria-label={`Map of ${places.length} destinations`}
    />
  );
}
