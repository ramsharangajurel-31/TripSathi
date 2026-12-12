import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "../trip/tripMap.css";

const TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
const NEPAL_CENTER = [28.3, 84.1];

const round5 = (value) => Math.round(value * 100000) / 100000;

/**
 * A map where an administrator clicks (or drags the pin) to set a location.
 * Loaded on demand by LocationField.
 *
 * Props
 *  point    { latitude, longitude } as numbers, or null when none is set
 *  focus    { latitude, longitude } to open on when there is no point (optional)
 *  onPick   function(latitude, longitude): called with numbers rounded to 5 places
 */
export default function LocationPickerMap({ point, focus, onPick }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const pickRef = useRef(onPick);

  useEffect(() => {
    pickRef.current = onPick;
  });

  // The map itself is created once.
  useEffect(() => {
    const start = point || focus;
    const map = L.map(containerRef.current).setView(
      start ? [start.latitude, start.longitude] : NEPAL_CENTER,
      point ? 11 : focus ? 10 : 6
    );
    L.tileLayer(TILES, { maxZoom: 18, attribution: ATTRIBUTION }).addTo(map);

    map.on("click", (event) => pickRef.current(round5(event.latlng.lat), round5(event.latlng.lng)));
    mapRef.current = map;

    // The map may be created inside a dialog that is still opening.
    const timer = window.setTimeout(() => map.invalidateSize(), 150);

    return () => {
      window.clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // Created once: later point changes are handled by the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The pin follows the numbers.
  const latitude = point?.latitude;
  const longitude = point?.longitude;

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (latitude === undefined || longitude === undefined) {
      markerRef.current?.remove();
      markerRef.current = null;
      return;
    }

    const position = [latitude, longitude];

    if (!markerRef.current) {
      markerRef.current = L.marker(position, { draggable: true, title: "Drag to adjust" })
        .addTo(map)
        .on("dragend", (event) => {
          const { lat, lng } = event.target.getLatLng();
          pickRef.current(round5(lat), round5(lng));
        });
    } else {
      markerRef.current.setLatLng(position);
    }

    if (!map.getBounds().contains(position)) map.panTo(position);
  }, [latitude, longitude]);

  return (
    <div
      ref={containerRef}
      className="trip-map trip-map--picker"
      role="region"
      aria-label="Map: click to set the location"
    />
  );
}
