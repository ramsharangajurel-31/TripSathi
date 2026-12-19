import { useMemo } from "react";
import { Link } from "react-router-dom";

import Badge from "../ui/Badge";
import Card from "../ui/Card";
import { tripPath } from "../../data/dashboardData";
import { buildComparisonGroups } from "../../utils/comparisonView";
import useT from "../../hooks/useT";

function Cell({ value, isBetter, tag }) {
  const { t } = useT();
  return (
    <td>
      <span className="compare-cell">
        <span>{value}</span>
        {isBetter && tag && (
          <Badge variant="success">
            {tag}
            <span className="sr-only">{t("than the other trip")}</span>
          </Badge>
        )}
      </span>
    </td>
  );
}

/**
 * Side-by-side comparison of two trips: a short plain-language summary, then
 * a table grouped into Overview, Cost and Plan. "Lower" / "Higher" tags mark
 * the better value only for cost rows and remaining budget.
 * The numbers, the marks and the summary sentences come from the server.
 *
 * Props
 *  comparison     the server's answer from POST /api/trips/compare
 *  tripA, tripB   the two trip summaries (used for the traveller counts)
 */
export default function ItineraryComparison({ comparison, tripA, tripB }) {
  const { t } = useT();
  const groups = useMemo(
    () => buildComparisonGroups(comparison, tripA, tripB),
    [comparison, tripA, tripB]
  );

  return (
    <Card title={t("Comparison")} headingLevel="h2">
      <h3 className="whatif__group-title">{t("Summary")}</h3>
      <ul className="insights">
        {comparison.insights.map((text) => (
          <li key={text}>{text}</li>
        ))}
      </ul>

      <div className="table-wrapper">
        <table className="table compare-table compare-table--trips">
          <caption className="sr-only">
            Side-by-side comparison of {comparison.a.title} and {comparison.b.title}
          </caption>
          <thead>
            <tr>
              <th scope="col">{t("Item")}</th>
              <th scope="col">
                <Link to={tripPath(comparison.a.id)}>{comparison.a.title}</Link>
              </th>
              <th scope="col">
                <Link to={tripPath(comparison.b.id)}>{comparison.b.title}</Link>
              </th>
            </tr>
          </thead>

          {groups.map((group) => (
            <tbody key={t(group.title)}>
              <tr className="compare-table__group">
                <th scope="rowgroup" colSpan={3}>
                  {t(group.title)}
                </th>
              </tr>
              {group.rows.map((row) => (
                <tr
                  key={row.key}
                  className={row.key === "total" ? "compare-table__strong" : undefined}
                >
                  <th scope="row">{t(row.label)}</th>
                  <Cell value={row.a} isBetter={row.better === "a"} tag={row.tag} />
                  <Cell value={row.b} isBetter={row.better === "b"} tag={row.tag} />
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>

      <ul className="cost-notes">
        <li>{t("Lower and Higher mark the better value for costs and remaining budget only. A cheaper trip is not always the better one.")}</li>
        <li>{comparison.intensityRule}</li>
        <li>{comparison.disclaimer}</li>
      </ul>
    </Card>
  );
}