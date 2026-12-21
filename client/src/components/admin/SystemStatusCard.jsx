import { FiAlertCircle, FiCheckCircle } from "react-icons/fi";

import ErrorState from "../common/ErrorState";
import SkeletonLoader from "../common/SkeletonLoader";
import Card from "../ui/Card";
import useServerQuery from "../../hooks/useServerQuery";
import { fetchSystemStatus } from "../../services/adminApi";

const ENVIRONMENT_LABELS = { production: "live site", development: "test setup", test: "automated test" };

function uptimeText(seconds) {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days} d ${hours} h`;
  if (hours > 0) return `${hours} h ${minutes} min`;
  return `${minutes} min`;
}

const Row = ({ ok, children }) => (
  <li>
    <span className="health__row">
      {ok ? <FiCheckCircle className="health__icon" aria-hidden="true" /> : <FiAlertCircle className="health__icon" aria-hidden="true" />}
      <span>{children}</span>
    </span>
  </li>
);

/** Is the server healthy right now? Counts are kept in server memory and restart from zero with the server. */
export default function SystemStatusCard() {
  const { data, loading, error, reload } = useServerQuery("system-status", (signal) => fetchSystemStatus(signal));

  return (
    <Card title="System" headingLevel="h2">
      {error && !data ? (
        <ErrorState title="Could not load the system status" message={error.message} onRetry={reload} />
      ) : loading && !data ? (
        <SkeletonLoader variant="list" rows={4} />
      ) : (
        <>
          <ul className="health">
            <Row ok={data.database === "connected"}>
              Database: <strong>{data.database}</strong>
            </Row>
            <Row ok>
              Running for <strong>{uptimeText(data.uptimeSeconds)}</strong> ({ENVIRONMENT_LABELS[data.environment] ?? data.environment})
            </Row>
            <Row ok={data.configured.email}>Email: {data.configured.email ? "configured" : "not configured (reset and verification emails are not sent)"}</Row>
            <Row ok={data.configured.aiAssistant}>
              AI assistant: {data.configured.aiAssistant ? `configured (${data.configured.aiProvider})` : "not configured (the built-in answers are used)"}
            </Row>
            <Row ok>Weather: {data.weatherSource}</Row>
          </ul>

          <table className="cost-table cost-table--numeric">
            <caption className="sr-only">Counts since the server started</caption>
            <thead>
              <tr>
                <th scope="col">Since the server started</th>
                <th scope="col">Count</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Requests</th>
                <td>{data.counters.requests}</td>
              </tr>
              <tr>
                <th scope="row">Server errors (5xx)</th>
                <td>{data.counters.serverErrors}</td>
              </tr>
              <tr>
                <th scope="row">Blocked by rate limits (429)</th>
                <td>{data.counters.rateLimited}</td>
              </tr>
              <tr>
                <th scope="row">Failed sign-ins</th>
                <td>{data.counters.failedLogins}</td>
              </tr>
            </tbody>
          </table>

          <p className="health__note">{data.note}</p>
        </>
      )}
    </Card>
  );
}
