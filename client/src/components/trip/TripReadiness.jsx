import { useState } from "react";
import { FiAlertTriangle, FiCalendar, FiCheckCircle, FiCircle, FiInfo, FiRefreshCw } from "react-icons/fi";
import { toast } from "react-toastify";

import ErrorState from "../common/ErrorState";
import SkeletonLoader from "../common/SkeletonLoader";
import Badge from "../ui/Badge";
import Button from "../ui/Button";
import Card from "../ui/Card";
import useReadiness from "../../hooks/useReadiness";
import { toApiError } from "../../services/api";
import { downloadCalendarFile } from "../../services/planningApi";
import useT from "../../hooks/useT";

const OVERALL = {
  ready: { label: "Ready", variant: "success" },
  almost: { label: "Almost ready", variant: "info" },
  "not-ready": { label: "Not ready yet", variant: "warning" },
  over: { label: "Trip ended", variant: "neutral" },
};

const ICONS = {
  ready: <FiCheckCircle />, todo:<FiCircle />, attention:<FiAlertTriangle />, info:<FiInfo />,
};
const STATUS_TEXT = { ready: "Ready", todo: "To do", attention: "Needs attention", info: "Not known" };

/**
 * "Is this trip ready?": a status, then each thing we checked with its reason.
 * There is no score. Items marked "You confirm" are ticked by the traveller
 * and are not verified by TripSathi. "Add to calendar" downloads an .ics file.
 */
export default function TripReadiness({ trip }) {
  const { t } = useT();
  const { readiness, status, error, saving, reload, setConfirmed } = useReadiness(trip.id);
  const [downloading, setDownloading] = useState(false);

  const handleConfirm = async (key, checked) => {
    const current = readiness.items.filter((item) => item.self && item.status === "ready").map((item) => item.confirmKey);
    const next = checked ? [...new Set([...current, key])] : current.filter((value) => value !== key);
    const result = await setConfirmed(next);
    if (!result.ok) toast.error(result.error);
  };

  const handleCalendar = async () => {
    setDownloading(true);
    try {
      const { blob, fileName } = await downloadCalendarFile(trip.id);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      document.body.append(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (failure) {
      toast.error(toApiError(failure).message);
    } finally {
      setDownloading(false);
    }
  };

  const overall = readiness ? OVERALL[readiness.status] : null;

  return (
    <Card
      title={t("Trip readiness")}
      headingLevel="h2"
      className="readiness"
      actions={
        <div className="readiness__actions no-print">
          <Button variant="ghost" size="sm" leftIcon={<FiRefreshCw />} onClick={reload}>{t("Check again")}</Button>
          <Button variant="outline" size="sm" leftIcon={<FiCalendar />} loading={downloading} onClick={handleCalendar}>{t("Add to calendar")}</Button>
        </div>
      }
    >
      {status === "loading" && <SkeletonLoader variant="block" height={140} />}

      {status === "error" && <ErrorState title={t("Could not check readiness")} message={error.message} onRetry={reload} />}

      {status === "ready" && (
        <>
          <p className="readiness__summary" aria-live="polite">
            {overall && <Badge variant={overall.variant}>{overall.label}</Badge>} <span>{readiness.summary}</span>
          </p>

          <ul className="readiness__list">
            {readiness.items.map((item) => (
              <li key={item.key} className={`readiness__item readiness__item--${item.status}`}>
                <span className="readiness__icon" aria-hidden="true">
                  {ICONS[item.status]}
                </span>
                <div className="readiness__text">
                  {item.self ? (
                    <label className="readiness__confirm">
                      <input
                        type="checkbox"
                        checked={item.status === "ready"}
                        disabled={saving}
                        onChange={(event) => handleConfirm(item.confirmKey, event.target.checked)}
                      />
                      <span>
                        <strong>{t(item.label)}</strong> <em>{t("You confirm")}</em>
                      </span>
                    </label>
                  ) : (
                    <strong>{t(item.label)}</strong>
                  )}
                  <span className="readiness__reason">
                    <span className="sr-only">{STATUS_TEXT[item.status]}. </span>
                    {item.reason}
                  </span>
                </div>
              </li>
            ))}
          </ul>

          <p className="readiness__note">{readiness.disclaimer}</p>
        </>
      )}
    </Card>
  );
}
