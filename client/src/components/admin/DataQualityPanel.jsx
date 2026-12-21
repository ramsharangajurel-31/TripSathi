import { FiAlertCircle, FiCheckCircle } from "react-icons/fi";

import Card from "../ui/Card";

const ROWS = [
  { key: "destinations", label: "Destinations" },
  { key: "attractions", label: "Attractions" },
  { key: "activities", label: "Activities" },
  { key: "protectedAreas", label: "Park entry fees" },
  { key: "routeLegs", label: "Route legs" },
  { key: "riskProfiles", label: "Risk profiles" },
];

const GROUPS = [
  { key: "destinations", label: "Destinations" },
  { key: "attractions", label: "Attractions" },
  { key: "activities", label: "Activities" },
];
const REASONS = { same: "same name apart from spacing or punctuation", "one-letter": "names differ by one letter" };

/** Names that may be the same thing written twice. Only a list: nothing is merged or hidden for you. */
function NearDuplicates({ groups }) {
  const rows = GROUPS.flatMap((group) => (groups?.[group.key] ?? []).map((pair) => ({ ...pair, group: group.label })));

  return (
    <section aria-labelledby="near-duplicates-title">
      <h3 id="near-duplicates-title">Names that may be duplicates</h3>
      {rows.length === 0 ? (
        <p className="health__ok">
          <FiCheckCircle aria-hidden="true" /> No similar names were found.
        </p>
      ) : (
        <>
          <p className="health__note">
            Check each pair. If it is the same place, hide or delete one in its own page. Similar is not always the same: two real places can have close names.
          </p>
          <ul className="health">
            {rows.map((pair) => (
              <li key={`${pair.group}-${pair.a.id}-${pair.b.id}`}>
                <span className="health__row">
                  <FiAlertCircle className="health__icon" aria-hidden="true" />
                  <span>
                    {pair.group}: <strong>{pair.a.name}</strong> and <strong>{pair.b.name}</strong>
                    {pair.destination ? ` in ${pair.destination}` : ""} ({REASONS[pair.reason]})
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

/**
 * How much of the data a person has checked against a source. `report` is
 * the server's data-quality report. Nothing is "verified" until a person
 * records a source and a date, so the figures start at 0 %.
 */
export default function DataQualityPanel({ report }) {
  const { collections, gaps, routeLegsByMethod } = report;
  const problems = [
    { id: "dloc", count: gaps.destinationsWithoutCoordinates, text: "destinations have no coordinates" },
    { id: "aloc", count: gaps.attractionsWithoutCoordinates, text: "attractions have no coordinates" },
    { id: "legs", count: gaps.destinationsWithoutRoadLeg, text: "destinations have no stored road leg" },
    { id: "risk", count: gaps.highDestinationsWithoutRiskProfile, text: "high-altitude destinations have no risk profile" },
  ].filter((item) => item.count > 0);

  return (
    <Card title="Data quality" headingLevel="h2">
      <table className="cost-table cost-table--numeric">
        <caption className="sr-only">Verified and estimated records in each collection</caption>
        <thead>
          <tr>
            <th scope="col">Data</th>
            <th scope="col">Total</th>
            <th scope="col">Verified</th>
            <th scope="col">Estimated</th>
            <th scope="col">Stale</th>
          </tr>
        </thead>
        <tbody>
          {ROWS.map((row) => {
            const item = collections[row.key];
            return (
              <tr key={row.key}>
                <th scope="row">{row.label}</th>
                <td>{item.total}</td>
                <td>
                  {item.verified} ({item.verifiedPercent}%)
                </td>
                <td>{item.estimated}</td>
                <td>{item.stale}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <p className="health__note">
        Stale means verified more than {report.staleAfterDays} days ago. Route legs by origin:{" "}
        {Object.entries(routeLegsByMethod)
          .map(([method, count]) => `${method} ${count}`)
          .join(", ") || "none"}
        .
      </p>

      {problems.length === 0 ? (
        <p className="health__ok">
          <FiCheckCircle aria-hidden="true" /> No coordinates or road legs are missing.
        </p>
      ) : (
        <ul className="health">
          {problems.map((item) => (
            <li key={item.id}>
              <span className="health__row">
                <FiAlertCircle className="health__icon" aria-hidden="true" />
                <span>
                  <strong>{item.count}</strong> {item.text}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}

      <NearDuplicates groups={report.nearDuplicates} />

      <p className="health__note">{report.note}</p>
    </Card>
  );
}
