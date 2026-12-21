import ErrorState from "../common/ErrorState";
import SkeletonLoader from "../common/SkeletonLoader";
import Badge from "../ui/Badge";
import Card from "../ui/Card";
import useServerQuery from "../../hooks/useServerQuery";
import { fetchSensitivity } from "../../services/planningApi";
import { fitLabel } from "../../utils/fitLabels";
import { formatCurrency } from "../../utils/formatCurrency";
import useT from "../../hooks/useT";

/** The saved plan at other budgets: where it stops fitting, and the budget that is comfortable. */
export default function BudgetSensitivity({ trip }) {
  const { t } = useT();
  const { data, loading, error, reload } = useServerQuery(`${trip.id}:${trip.version}`, (signal) => fetchSensitivity(trip.id, signal));

  if (!data) {
    return (
      <Card title={t("If the budget changes")} headingLevel="h2">
        {loading && <SkeletonLoader variant="list" rows={3} />}
        {error && <ErrorState title={t("Could not check other budgets")} message={error.message} onRetry={reload} />}
      </Card>
    );
  }

  // When no row that covers the cost reaches "Works well", the budget is not what limits the
  // plan: say what does.
  const affordable = data.rows.filter((row) => row.classification !== "infeasible");
  const budgetIsNotTheLimit = affordable.length > 0 && affordable.every((row) => row.classification !== "feasible") && data.otherIssues?.length > 0;

  return (
    <Card title={t("If the budget changes")} headingLevel="h2" actions={<Badge variant="info">{t("Simulated estimates")}</Badge>}>
      <p className="results-note">
        This plan is estimated at {formatCurrency(data.total)}. It stays within budget from {formatCurrency(data.minimumBudget)}, and is comfortably within it from about{" "}
        {formatCurrency(data.comfortBudget)}.
      </p>
      {budgetIsNotTheLimit && (
        <div className="alert alert--info" role="note">
          <div>
            <p>{t("A bigger or smaller budget does not change this rating. What holds it back:")}</p>
            <ul>
              {data.otherIssues.map((message) => (
                <li key={message}>{message}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
      <div className="table-wrapper">
        <table className="table">
          <caption className="sr-only">{t("The same plan at other budgets")}</caption>
          <thead>
            <tr>
              <th scope="col">{t("Budget change")}</th>
              <th scope="col">{t("Budget")}</th>
              <th scope="col">{t("Left over")}</th>
              <th scope="col">{t("Fit")}</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((row) => (
              <tr key={row.changePercent}>
                <th scope="row">{row.changePercent === 0 ? "Current" : `${row.changePercent > 0 ? "+" : ""}${row.changePercent}%`}</th>
                <td>{formatCurrency(row.budget)}</td>
                <td>{row.remaining >= 0 ? formatCurrency(row.remaining) : `Over by ${formatCurrency(-row.remaining)}`}</td>
                <td>
                  <Badge variant={fitLabel(row.classification).variant}>{fitLabel(row.classification).text}</Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="results-note">{data.note}</p>
    </Card>
  );
}
