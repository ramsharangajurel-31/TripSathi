import { useState } from "react";
import { toast } from "react-toastify";
import { FiRotateCcw } from "react-icons/fi";

import ConfirmDialog from "../common/ConfirmDialog";
import ErrorState from "../common/ErrorState";
import SkeletonLoader from "../common/SkeletonLoader";
import Badge from "../ui/Badge";
import Button from "../ui/Button";
import Card from "../ui/Card";
import useServerQuery from "../../hooks/useServerQuery";
import { refreshTrips } from "../../hooks/useTrips";
import { toApiError } from "../../services/api";
import { fetchVersions, restoreVersionRequest } from "../../services/planningApi";
import { formatCurrency } from "../../utils/formatCurrency";
import { formatRelativeTime } from "../../utils/formatDate";
import useT from "../../hooks/useT";

const REASON_LABELS = {
  created: "Created",
  edited: "Edited",
  regenerated: "Re-planned",
  restored: "Restored from an older version",
};

/**
 * The saved history of one trip. Every change (create, edit, re-plan,
 * restore) is kept as a numbered version, and an older version can be put
 * back. Restoring never erases anything: it saves the old plan as a NEW
 * version on top.
 *
 * Props
 *  trip        the full trip (needs id and version)
 *  onRestored  called after a successful restore so the page reloads the trip
 */
export default function VersionHistory({ trip, onRestored }) {
  const { t } = useT();
  const { data, loading, error, reload } = useServerQuery(
    `${trip.id}:${trip.version}`,
    (signal) => fetchVersions(trip.id, signal)
  );

  const [pending, setPending] = useState(null); // the version row to restore
  const [restoring, setRestoring] = useState(false);

  const handleRestore = async () => {
    const target = pending;
    setPending(null);
    setRestoring(true);

    try {
      await restoreVersionRequest(trip.id, target.version, trip.version);
      toast.success(`Version ${target.version} was put back as a new version.`);
      refreshTrips();
      onRestored();
    } catch (failure) {
      const info = toApiError(failure);
      toast.error(
        info.code === "VERSION_CONFLICT"
          ? "This trip was changed somewhere else. Reloading the latest version."
          : info.message
      );
      if (info.code === "VERSION_CONFLICT") onRestored();
    } finally {
      setRestoring(false);
    }
  };

  const items = data?.items || [];
  const maxKept = data?.meta?.maxKept;

  return (
    <Card title={t("Version history")} headingLevel="h2">
      {!data && loading && <SkeletonLoader variant="list" rows={3} />}

      {!data && error && (
        <ErrorState title={t("Could not load the history")} message={error.message} onRetry={reload} />
      )}

      {data && items.length <= 1 && (
        <p className="results-note">{t("No earlier versions yet. A version is saved each time you edit this trip, so you can go back to an older plan.")}</p>
      )}

      {data && items.length > 1 && (
        <div className="table-wrapper">
          <table className="table">
            <caption className="sr-only">{t("Saved versions of this trip, newest first")}</caption>
            <thead>
              <tr>
                <th scope="col">{t("Version")}</th>
                <th scope="col">{t("What happened")}</th>
                <th scope="col">{t("When")}</th>
                <th scope="col">{t("Estimated total")}</th>
                <th scope="col">
                  <span className="sr-only">{t("Action")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.version}>
                  <th scope="row">
                    Version {item.version}{" "}
                    {item.current && <Badge variant="success">{t("Current")}</Badge>}
                  </th>
                  <td>
                    {REASON_LABELS[item.reason] || item.reason}
                    {item.editedByName && <span className="text-sm"> · {t("by {name}", { name: item.editedByName })}</span>}
                  </td>
                  <td>
                    <time dateTime={item.createdAt}>{formatRelativeTime(item.createdAt)}</time>
                  </td>
                  <td>{formatCurrency(item.costs.total)}</td>
                  <td>
                    {!item.current && (
                      <Button
                        variant="ghost"
                        size="sm"
                        leftIcon={<FiRotateCcw />}
                        disabled={restoring}
                        onClick={() => setPending(item)}
                        aria-label={`Restore version ${item.version}`}
                      >{t("Restore")}</Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {maxKept && items.length > 1 && (
        <p className="cost-notes">The latest {maxKept} versions are kept.</p>
      )}

      <ConfirmDialog
        isOpen={Boolean(pending)}
        variant="warning"
        icon={<FiRotateCcw />}
        title={pending ? `Restore version ${pending.version}?` : "Restore this version?"}
        message={t("The trip will go back to that version's itinerary, dates, travellers and budget. Your current version stays in the history, so you can undo this.")}
        confirmLabel={t("Restore")}
        onConfirm={handleRestore}
        onCancel={() => setPending(null)}
      />
    </Card>
  );
}