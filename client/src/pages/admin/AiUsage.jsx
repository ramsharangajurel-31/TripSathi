import { useState } from "react";

import ErrorState from "../../components/common/ErrorState";
import PageHeader from "../../components/common/PageHeader";
import SkeletonLoader from "../../components/common/SkeletonLoader";
import Card from "../../components/ui/Card";
import useServerQuery from "../../hooks/useServerQuery";
import usePageTitle from "../../hooks/usePageTitle";
import { ADMIN_PATHS } from "../../data/adminNavigation";
import { fetchAiUsage } from "../../services/adminApi";
import { explainAiError } from "../../utils/aiErrors";
import { formatDate, todayISO } from "../../utils/formatDate";

const PERIODS = [
  { days: 1, label: "Last day" },
  { days: 7, label: "7 days" },
  { days: 30, label: "30 days" },
  { days: 90, label: "90 days" },
];

const FEATURE_LABELS = { chat: "Assistant chat", extract: "Describe your trip", "trip-chat": "Trip assistant" };
const STATUS_LABELS = { ok: "Answered", error: "Failed" };
const number = (value) => new Intl.NumberFormat("en").format(value);

/** Admin page: how much the AI assistant was used. No question or answer text is stored. */
export default function AiUsage() {
  usePageTitle("AI usage");
  const [days, setDays] = useState(30);
  const { data, loading, error, reload } = useServerQuery(`ai-usage|${days}`, (signal) => fetchAiUsage(days, signal));

  return (
    <>
      <PageHeader
        title="AI usage"
        subtitle="How often the assistant was used and how it went. Questions and answers are never stored."
        breadcrumbs={[{ label: "Admin", to: ADMIN_PATHS.home }, { label: "AI usage" }]}
      />

      <div className="filter-tabs" role="group" aria-label="Period">
        {PERIODS.map((period) => (
          <button
            key={period.days}
            type="button"
            className={`filter-tab${days === period.days ? " is-active" : ""}`}
            aria-pressed={days === period.days}
            onClick={() => setDays(period.days)}
          >
            {period.label}
          </button>
        ))}
      </div>

      {error && !data ? (
        <ErrorState title="Could not load AI usage" message={error.message} onRetry={reload} />
      ) : loading && !data ? (
        <SkeletonLoader variant="table" rows={5} columns={6} />
      ) : (
        <Card title={`Last ${data.days} ${data.days === 1 ? "day" : "days"}`} headingLevel="h2">
          <p>
            <strong>{number(data.totals.calls)}</strong> calls · <strong>{number(data.totals.inputTokens)}</strong> input tokens ·{" "}
            <strong>{number(data.totals.outputTokens)}</strong> output tokens ·{" "}
            {data.totals.estimatedCostUsd === null ? "cost not shown (token prices have not been set up)" : `about $${data.totals.estimatedCostUsd} (estimate)`}
          </p>

          {data.items.length === 0 ? (
            <p className="health__note">No AI calls were recorded in this period.</p>
          ) : (
            <div className="table-wrapper">
              <table className="cost-table cost-table--numeric">
                <caption className="sr-only">AI calls by feature and result</caption>
                <thead>
                  <tr>
                    <th scope="col">Feature</th>
                    <th scope="col" className="cost-table__text">Result</th>
                    <th scope="col">Calls</th>
                    <th scope="col">Input tokens</th>
                    <th scope="col">Output tokens</th>
                    <th scope="col">Average time</th>
                    <th scope="col">Fallbacks</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((item) => (
                    <tr key={`${item.feature}-${item.status}`}>
                      <th scope="row">{FEATURE_LABELS[item.feature] ?? item.feature}</th>
                      <td className="cost-table__text">{STATUS_LABELS[item.status] ?? item.status}</td>
                      <td>{number(item.calls)}</td>
                      <td>{number(item.inputTokens)}</td>
                      <td>{number(item.outputTokens)}</td>
                      <td>{number(item.avgLatencyMs)} ms</td>
                      <td>{number(item.fallbacks)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {data.errors?.length > 0 && (
            <>
              <h3 className="admin-subhead">Why calls failed</h3>
              <ul className="health">
                {data.errors.map((item) => {
                  const { meaning, action } = explainAiError(item.code);
                  return (
                    <li key={`${item.feature}-${item.code}`}>
                      <span className="health__row">
                        <span>
                          <strong>{number(item.count)}</strong> {FEATURE_LABELS[item.feature] ?? item.feature}: {meaning} {action}{" "}
                          <small>
                            (code {item.code}, last on {formatDate(todayISO(new Date(item.lastAt)))})
                          </small>
                        </span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </>
          )}

          <p className="health__note">{data.note}</p>
        </Card>
      )}
    </>
  );
}
