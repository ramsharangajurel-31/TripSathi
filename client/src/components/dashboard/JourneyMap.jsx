import Card from "../ui/Card";
import classNames from "../../utils/classNames";
import useT from "../../hooks/useT";

// A tile map: west is on the left, the hills and mountains on the top row.
// Not to scale. Each province is one tile.
const TILES = [
  { key: "sudurpashchim", name: "Sudurpashchim", col: "1 / 2", row: "1" },
  { key: "karnali", name: "Karnali", col: "2 / 3", row: "1" },
  { key: "gandaki", name: "Gandaki", col: "3 / 4", row: "1" },
  { key: "bagmati", name: "Bagmati", col: "4 / 5", row: "1" },
  { key: "koshi", name: "Koshi", col: "5 / 6", row: "1" },
  { key: "lumbini", name: "Lumbini", col: "2 / 4", row: "2" },
  { key: "madhesh", name: "Madhesh", col: "4 / 6", row: "2" },
];

/** The seven provinces, lit when a trip plans a place in them. `counts`: Map of province key to places. */
export default function JourneyMap({ counts }) {
  const { t } = useT();
  const visited = TILES.filter((tile) => (counts.get(tile.key) || 0) > 0).length;

  return (
    <Card title={t("Your Nepal journey")} headingLevel="h2" actions={<span className="badges__count">{visited} of 7</span>}>
      <ul className="journey-map" aria-label={t("Provinces you have planned")}>
        {TILES.map((tile) => {
          const count = counts.get(tile.key) || 0;
          return (
            <li
              key={tile.key}
              className={classNames("journey-tile", count > 0 && "journey-tile--lit")}
              style={{ gridColumn: tile.col, gridRow: tile.row }}
            >
              <strong>{tile.name}</strong>
              <span>{count > 0 ? `${count} ${count === 1 ? "place" : "places"}` : "Not yet"}</span>
            </li>
          );
        })}
      </ul>
      <p className="journey-map__note">
        {visited === 7 ? "You have planned all of Nepal. Wonderful!" : "Plan a place in each province to light up the map. Tiles are not to scale."}
      </p>
    </Card>
  );
}
