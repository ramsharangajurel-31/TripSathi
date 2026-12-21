import { useEffect, useRef } from "react";
import L from "leaflet";
import { NEPAL_BOUNDS, limitToNepal, lockMinZoomToNepal } from "../../utils/mapStyle";
import { BOUNDARY_CREDIT, addProvinceLayer } from "../explore/provinceLayer";
import "leaflet/dist/leaflet.css";
import "../trip/tripMap.css";

const text = (tag, content, className) => {
  const element = document.createElement(tag);
  element.textContent = content;
  if (className) element.className = className;
  return element;
};

// The catalog says "Karnali Province"; the map shapes say "Karnali".
const shortProvince = (name) => String(name ?? "").replace(/ Province$/, "");
const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;

/**
 * A map of Nepal with a pin for every destination and every attraction that
 * has a saved location. Loaded on demand by ExploreMap.
 *
 * Props
 *  places       [{ slug, name, province, tagline, latitude, longitude }]
 *  attractions  [{ id, name, type, destination, destinationName, province, latitude, longitude }]
 *  getWeather   function(slug) -> { tempC, summary } or null. Read when a card
 *               opens, so the weather shows once it has loaded.
 *  onPlan       function(slug): where the "Plan a trip" link goes
 *  onProvince   function(name): a province was clicked
 *
 * Everything shown is built from text nodes only: a name can never be read as HTML.
 * An attraction shows the weather of its destination, because the weather
 * service answers per destination.
 */
export default function NepalMap({ places, attractions = [], getWeather, onPlan, onProvince }) {
  const containerRef = useRef(null);
  const weatherRef = useRef(getWeather);
  const planRef = useRef(onPlan);
  const provinceRef = useRef(onProvince);

  useEffect(() => {
    weatherRef.current = getWeather;
    planRef.current = onPlan;
    provinceRef.current = onProvince;
  });

  useEffect(() => {
    // A clean vector map of Nepal and its provinces: no photo tiles.
    const map = L.map(containerRef.current, {
      scrollWheelZoom: false,
      attributionControl: false,
      zoomSnap: 0.25,
      maxZoom: 10,
    });
    L.control.attribution({ prefix: false }).addAttribution(BOUNDARY_CREDIT).addTo(map);
    limitToNepal(map);

    // ----- Province panel: what is in the province under the pointer -----
    const counts = {};
    places.forEach((place) => {
      const key = shortProvince(place.province);
      counts[key] ??= { places: 0, attractions: 0 };
      counts[key].places += 1;
    });
    attractions.forEach((attraction) => {
      const key = shortProvince(attraction.province);
      counts[key] ??= { places: 0, attractions: 0 };
      counts[key].attractions += 1;
    });

    const info = L.control({ position: "topright" });
    let infoBox;
    const showInfo = (name) => {
      infoBox.replaceChildren();
      if (!name) {
        infoBox.append(text("strong", "Nepal"), text("span", "Hover a province to see what is in it."));
        return;
      }
      const found = counts[name] ?? { places: 0, attractions: 0 };
      infoBox.append(text("strong", name), text("span", `${plural(found.places, "destination")} on the map`));
      if (found.attractions > 0) infoBox.append(text("span", `${plural(found.attractions, "attraction")} on the map`));
      infoBox.append(text("em", "Select to explore"));
    };
    info.onAdd = () => {
      infoBox = L.DomUtil.create("div", "map-info");
      showInfo(null);
      return infoBox;
    };
    info.addTo(map);

    addProvinceLayer(map, {
      onSelect: (name) => provinceRef.current?.(name),
      onHover: showInfo,
    });

    // ----- Hover card and click popup -----
    const weatherText = (slug, prefix) => {
      const weather = weatherRef.current(slug);
      return weather ? `${prefix}${weather.tempC}°C, ${weather.summary.toLowerCase()}` : "";
    };

    const buildCard = (title, subtitle, weather) => {
      const box = document.createElement("div");
      box.append(text("strong", title));
      if (subtitle) box.append(text("span", subtitle));
      if (weather) box.append(text("span", weather, "map-card__weather"));
      return box;
    };

    const buildPopup = (title, lines, slug, label) => {
      const box = document.createElement("div");
      box.append(text("strong", title));
      lines.forEach((line) => {
        if (!line) return;
        const paragraph = text("p", line);
        paragraph.style.margin = "4px 0 0";
        box.append(paragraph);
      });

      const link = document.createElement("a");
      link.href = `/plan?destination=${encodeURIComponent(slug)}`;
      link.textContent = label;
      link.style.display = "inline-block";
      link.style.marginTop = "6px";
      link.addEventListener("click", (event) => {
        event.preventDefault();
        planRef.current(slug);
      });
      box.append(link);
      return box;
    };

    const pin = (extraClass) =>
      L.divIcon({
        className: `trip-map__pin ${extraClass}`,
        html: "<span></span>",
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });

    const destinationLayer = L.layerGroup();
    places.forEach((place) => {
      L.marker([place.latitude, place.longitude], { title: place.name, icon: pin("") })
        .bindTooltip(() => buildCard(place.name, place.province, weatherText(place.slug, "Now ")), {
          direction: "top",
          offset: [0, -10],
          className: "map-card",
          opacity: 1,
        })
        .bindPopup(() =>
          buildPopup(
            place.name,
            [place.province, place.tagline, weatherText(place.slug, "Now: ")],
            place.slug,
            "Plan a trip here"
          )
        )
        .addTo(destinationLayer);
    });

    const attractionLayer = L.layerGroup();
    attractions.forEach((attraction) => {
      L.marker([attraction.latitude, attraction.longitude], {
        title: attraction.name,
        icon: pin("trip-map__pin--attraction"),
      })
        .bindTooltip(
          () =>
            buildCard(
              attraction.name,
              `${attraction.type} · ${attraction.destinationName}`,
              weatherText(attraction.destination, `Weather in ${attraction.destinationName}: `)
            ),
          { direction: "top", offset: [0, -10], className: "map-card", opacity: 1 }
        )
        .bindPopup(() =>
          buildPopup(
            attraction.name,
            [
              `${attraction.type} in ${attraction.destinationName}`,
              weatherText(attraction.destination, `Weather in ${attraction.destinationName}: `),
            ],
            attraction.destination,
            `Plan a trip to ${attraction.destinationName}`
          )
        )
        .addTo(attractionLayer);
    });

    destinationLayer.addTo(map);
    attractionLayer.addTo(map);

    // ----- Layer switches -----
    const legend = L.control({ position: "bottomleft" });
    legend.onAdd = () => {
      const box = L.DomUtil.create("div", "map-legend");
      L.DomEvent.disableClickPropagation(box);

      const row = (layer, label, count, dotClass) => {
        const wrapper = document.createElement("label");
        const input = document.createElement("input");
        input.type = "checkbox";
        input.checked = true;
        input.addEventListener("change", () => (input.checked ? layer.addTo(map) : map.removeLayer(layer)));
        const dot = text("i", "", `map-legend__dot ${dotClass}`);
        dot.setAttribute("aria-hidden", "true");
        wrapper.append(input, dot, document.createTextNode(` ${label} (${count})`));
        return wrapper;
      };

      box.append(row(destinationLayer, "Destinations on the map", places.length, ""));
      if (attractions.length > 0) {
        box.append(row(attractionLayer, "Attractions on the map", attractions.length, "map-legend__dot--attraction"));
      }
      return box;
    };
    legend.addTo(map);

    // Always show all of Nepal, and never zoom out beyond it.
    map.fitBounds(NEPAL_BOUNDS);
    lockMinZoomToNepal(map);

    return () => map.remove();
  }, [places, attractions]);

  const label = `Map of Nepal with ${plural(places.length, "destination")}${
    attractions.length > 0 ? ` and ${plural(attractions.length, "attraction")}` : ""
  }: ${places.map((place) => place.name).join(", ")}`;

  return <div ref={containerRef} className="trip-map trip-map--home trip-map--vector" role="region" aria-label={label} />;
}
