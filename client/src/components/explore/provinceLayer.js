import L from "leaflet";
import provinces from "../../data/nepalProvinces.json";

/**
 * Draws Nepal and its seven provinces as a clean vector map (no photo tiles).
 * The boundaries are in src/data/nepalProvinces.json (geoBoundaries, CC BY 4.0).
 */
export const BOUNDARY_CREDIT =
  'Boundaries: <a href="https://www.geoboundaries.org" target="_blank" rel="noopener noreferrer">geoBoundaries</a> (CC BY 4.0)';

// Soft neighbouring tints, so provinces that touch are easy to tell apart.
const FILLS = {
  Koshi: "#a8dcd2",
  Madhesh: "#cfe8c4",
  Bagmati: "#8fd0c4",
  Gandaki: "#bfe5dc",
  Lumbini: "#a0d8cc",
  Karnali: "#cdeadf",
  Sudurpashchim: "#93cfcb",
};

const baseStyle = (name, active) => ({
  fillColor: active === name ? "#4fb8a8" : FILLS[name] ?? "#d6ece8",
  fillOpacity: 1,
  color: "#ffffff",
  weight: active === name ? 2.5 : 1.75,
  lineJoin: "round",
});

/**
 * Adds the provinces to a map.
 *
 * options
 *  active    name of a highlighted province
 *  onSelect  function(name): a province was clicked
 *  onHover   function(name | null): the pointer is over a province, or left it
 *
 * Returns { group, boundsOf(name) }.
 */
export function addProvinceLayer(map, { active = "", onSelect, onHover } = {}) {
  const layers = {};

  const group = L.geoJSON(provinces, {
    style: (feature) => baseStyle(feature.properties.name, active),
    onEachFeature(feature, layer) {
      const name = feature.properties.name;
      layers[name] = layer;

      // The name follows the pointer instead of sitting on the map, so it never hides a pin.
      layer.bindTooltip(name, {
        sticky: true,
        direction: "top",
        offset: [0, -8],
        className: "province-label",
        opacity: 1,
        interactive: false,
      });

      layer.on({
        mouseover: () => {
          layer.setStyle({ fillColor: "#6cc7b8", weight: 3 });
          onHover?.(name);
        },
        mouseout: () => {
          group.resetStyle(layer);
          onHover?.(null);
        },
        click: () => onSelect?.(name),
      });
    },
  }).addTo(map);

  return { group, boundsOf: (name) => layers[name]?.getBounds() };
}
