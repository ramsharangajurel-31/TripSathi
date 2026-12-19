import { Link } from "react-router-dom";
import { FiArrowRight, FiCheckCircle, FiCircle } from "react-icons/fi";

import Card from "../ui/Card";
import { tripPath } from "../../data/dashboardData";
import useChecklist from "../../hooks/useChecklist";
import useExpenses from "../../hooks/useExpenses";
import useT from "../../hooks/useT";

const DOCUMENTS_GROUP = "Documents and money";

function Row({ done, label, detail, to }) {
  return (
    <li>
      <Link to={to} className="get-ready__row">
        {done ? <FiCheckCircle className="get-ready__tick" aria-hidden="true" /> : <FiCircle aria-hidden="true" />}
        <span className="get-ready__label">{label}</span>
        <span className="get-ready__detail">{detail}</span>
        <FiArrowRight aria-hidden="true" />
      </Link>
    </li>
  );
}

/**
 * "Get ready" for the next trip: what is done and what is left, each row
 * opening the trip page. Reads the trip's own checklist and spending.
 * `trip` is a trip summary; `state` is "upcoming" or "ongoing".
 */
export default function GetReadyCard({ trip, state }) {
  const { t } = useT();
  const checklist = useChecklist(trip.id);
  const spending = useExpenses(trip.id);
  const link = tripPath(trip.id);

  const rows = [{ key: "plan", done: trip.activityCount > 0, label: "Itinerary planned", detail: trip.activityCount > 0 ? `${trip.activityCount} activities` : "Add activities" }];

  if (checklist.status === "ready" && checklist.items.length > 0) {
    const all = checklist.items;
    const documents = all.filter((item) => item.group === DOCUMENTS_GROUP);
    const packed = all.filter((item) => item.done).length;
    const documentsDone = documents.filter((item) => item.done).length;

    if (documents.length > 0) {
      rows.push({ key: "docs", done: documentsDone === documents.length, label: "Documents and money", detail: `${documentsDone} of ${documents.length}` });
    }
    rows.push({ key: "pack", done: packed === all.length, label: "Packing list", detail: `${packed} of ${all.length}` });
  }

  if (spending.status === "ready") {
    rows.push({
      key: "spend",
      done: spending.items.length > 0,
      label: state === "ongoing" ? "Track your spending" : "Spending tracker",
      detail: spending.items.length > 0 ? `${spending.items.length} entries` : "Nothing logged yet",
    });
  }

  const done = rows.filter((row) => row.done).length;
  const percent = Math.round((done / rows.length) * 100);

  return (
    <Card
      title={state === "ongoing" ? "On your trip" : "Get ready"}
      headingLevel="h2"
      actions={<span className="badges__count">{done} of {rows.length} done</span>}
    >
      <div className="get-ready__bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label={t("Trip readiness")}>
        <span style={{ width: `${percent}%` }} />
      </div>
      <ul className="get-ready">
        {rows.map((row) => (
          <Row key={row.key} done={row.done} label={t(row.label)} detail={row.detail} to={link} />
        ))}
      </ul>
    </Card>
  );
}
