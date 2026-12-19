import { FiAlertTriangle, FiInfo } from "react-icons/fi";

import Badge from "../ui/Badge";
import Card from "../ui/Card";
import { fitLabel, riskLabel } from "../../utils/fitLabels";
import useT from "../../hooks/useT";

const SEVERITY_VARIANT = { info: "neutral", moderate: "info", high: "warning", severe: "danger" };

/**
 * Risks and permits for a plan: season, altitude, closures, hazards and the
 * permits to arrange. `report` is the server's feasibility report. These are
 * planning notes from general rules and draft data, never live advisories,
 * and nothing here is added to the cost.
 */
export default function RiskPanel({ report, title = "Risks and permits" }) {
  const { t } = useT();
  if (!report) return null;

  const risk = riskLabel(report.riskClass);
  const fit = fitLabel(report.classification);
  const problems = report.items.filter((item) => item.severity !== "info" || item.hard);
  const notes = report.items.filter((item) => item.severity === "info" && !item.hard);
  const betterMonths = Object.entries(report.betterMonths || {});

  return (
    <Card title={title} headingLevel="h2">
      <p className="risk__summary">
        <Badge variant={risk.variant}>{risk.text}</Badge> <Badge variant={fit.variant}>{fit.text}</Badge>
      </p>

      {problems.length === 0 ? (
        <p className="risk__ok">{t("No season, altitude or hazard problems were found with the data we have.")}</p>
      ) : (
        <ul className="risk__list">
          {problems.map((item) => (
            <li key={`${item.code}-${item.destinationId}-${item.message}`} className="risk__item">
              <FiAlertTriangle aria-hidden="true" />
              <span>
                <Badge variant={SEVERITY_VARIANT[item.hard ? "severe" : item.severity]}>
                  {item.hard ? "Cannot work" : item.severity}
                </Badge>{" "}
                {item.message}
              </span>
            </li>
          ))}
        </ul>
      )}

      {betterMonths.length > 0 && (
        <p className="risk__months">
          <strong>{t("Better months:")}</strong> {betterMonths.map(([id, months]) => `${id.replace(/-/g, " ")}: ${months}`).join("; ")}
        </p>
      )}

      {report.permits.length > 0 && (
        <div className="risk__permits">
          <h3>{t("Permits to arrange")}</h3>
          <p className="risk__note">{t("Not included in the cost. Check the current rules and fees before you go.")}</p>
          <ul>
            {report.permits.map((permit) => (
              <li key={`${permit.destinationId}-${permit.name}`}>
                <strong>{permit.destination}:</strong> {permit.name}
                {permit.restricted && <Badge variant="warning">{t("Restricted area")}</Badge>} {permit.note}
              </li>
            ))}
          </ul>
        </div>
      )}

      {notes.length > 0 && (
        <details className="risk__details">
          <summary>{t("More notes")}</summary>
          <ul>
            {notes.map((item) => (
              <li key={`${item.code}-${item.destinationId}-${item.message}`}>{item.message}</li>
            ))}
          </ul>
        </details>
      )}

      <p className="risk__note">
        <FiInfo aria-hidden="true" /> {report.dataNotes.join(" ")} {report.disclaimer}
      </p>
    </Card>
  );
}
