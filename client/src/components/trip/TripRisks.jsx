import ErrorState from "../common/ErrorState";
import SkeletonLoader from "../common/SkeletonLoader";
import Card from "../ui/Card";
import RiskPanel from "./RiskPanel";
import useServerQuery from "../../hooks/useServerQuery";
import { fetchFeasibility } from "../../services/planningApi";
import useT from "../../hooks/useT";

/** Risks and permits for a saved trip (the server works them out from the trip's dates and places). */
export default function TripRisks({ trip }) {
  const { t } = useT();
  const { data, loading, error, reload } = useServerQuery(`${trip.id}:${trip.version}`, (signal) => fetchFeasibility(trip.id, signal));

  if (!data) {
    return (
      <Card title={t("Risks and permits")} headingLevel="h2">
        {loading && <SkeletonLoader variant="list" rows={2} />}
        {error && <ErrorState title={t("Could not check this trip")} message={error.message} onRetry={reload} />}
      </Card>
    );
  }
  return <RiskPanel report={data} />;
}
