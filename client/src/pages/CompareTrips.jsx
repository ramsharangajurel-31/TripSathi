import { useSearchParams } from "react-router-dom";
import { FiColumns, FiRepeat } from "react-icons/fi";

import PageHeader from "../components/common/PageHeader";
import EmptyState from "../components/common/EmptyState";
import ErrorState from "../components/common/ErrorState";
import SkeletonLoader from "../components/common/SkeletonLoader";
import Button from "../components/ui/Button";
import Select from "../components/ui/Select";
import ItineraryComparison from "../components/trip/ItineraryComparison";
import usePageTitle from "../hooks/usePageTitle";
import useServerQuery from "../hooks/useServerQuery";
import useTrips from "../hooks/useTrips";
import { DASHBOARD_PATHS } from "../data/dashboardData";
import { compareRequest } from "../services/planningApi";
import { formatDateRange } from "../utils/formatDate";
import useT from "../hooks/useT";

// The server compares the two trips. The versions are part of the key, so
// editing a trip makes the comparison fresh again.
function ComparePair({ tripA, tripB }) {
  const { t } = useT();
  const { data, error, reload } = useServerQuery(
    `${tripA.id}:${tripA.version}|${tripB.id}:${tripB.version}`,
    (signal) => compareRequest(tripA.id, tripB.id, signal)
  );

  if (!data && error) {
    return (
      <ErrorState
        title={t("Could not compare these trips")}
        message={error.message}
        onRetry={reload}
      />
    );
  }
  if (!data) {
    return <SkeletonLoader variant="block" height={320} />;
  }
  return <ItineraryComparison comparison={data} tripA={tripA} tripB={tripB} />;
}

/**
 * Compare two of the user's trips side by side.
 *
 * The two selected trips are kept in the address (?a=<id>&b=<id>) and
 * derived on every render: an unknown or missing id falls back to a sensible
 * default (newest trip, then the next one), so a deleted trip never leaves
 * the page broken.
 */
export default function CompareTrips() {
  const { t } = useT();
  usePageTitle(t("Compare trips"));

  const { trips, loading, error, reload } = useTrips();
  const [searchParams, setSearchParams] = useSearchParams();

  const header = (
    <PageHeader
      title={t("Compare trips")}
      subtitle={t("Put two itineraries side by side to compare cost, length and pace.")}
      breadcrumbs={[
        { label: "Dashboard", to: DASHBOARD_PATHS.home },
        { label: "Compare trips" },
      ]}
    />
  );

  if (loading) {
    return (
      <>
        {header}
        <SkeletonLoader variant="block" height={200} />
      </>
    );
  }

  if (error) {
    return (
      <>
        {header}
        <ErrorState title={t("Could not load your trips")} message={error.message} onRetry={reload} />
      </>
    );
  }

  if (trips.length < 2) {
    return (
      <>
        {header}
        <EmptyState
          icon={<FiColumns />}
          title={t("You need two trips to compare")}
          message={
            trips.length === 0
              ? "Create at least two itineraries and they can be compared here."
              : "You have one trip so far. Create another, or run the What-if simulator on this one and save the result as a new trip."
          }
          actionLabel="Create a trip"
          actionTo={DASHBOARD_PATHS.createTrip}
        />
      </>
    );
  }

  const tripA = trips.find((trip) => trip.id === searchParams.get("a")) || trips[0];
  const tripB =
    trips.find((trip) => trip.id === searchParams.get("b") && trip.id !== tripA.id) ||
    trips.find((trip) => trip.id !== tripA.id);

  const options = trips.map((trip) => ({
    value: trip.id,
    label: `${trip.title} · ${formatDateRange(trip.departureDate, trip.returnDate)}`,
  }));

  const apply = (a, b) => setSearchParams({ a, b }, { replace: true });

  // Choosing the trip that is already on the other side swaps the two.
  const handleSelect = (side) => (event) => {
    const chosen = event.target.value;
    let a = tripA.id;
    let b = tripB.id;

    if (side === "a") {
      if (chosen === b) b = a;
      a = chosen;
    } else {
      if (chosen === a) a = b;
      b = chosen;
    }
    apply(a, b);
  };

  return (
    <>
      {header}

      <div className="compare-toolbar no-print">
        <Select
          label={t("First trip")}
          name="compareA"
          options={options}
          value={tripA.id}
          onChange={handleSelect("a")}
        />
        <Button
          variant="secondary"
          iconOnly
          onClick={() => apply(tripB.id, tripA.id)}
          aria-label={t("Swap the two trips")}
        >
          <FiRepeat aria-hidden="true" />
        </Button>
        <Select
          label={t("Second trip")}
          name="compareB"
          options={options}
          value={tripB.id}
          onChange={handleSelect("b")}
        />
      </div>

      <p className="wizard__note" style={{ marginTop: 0, marginBottom: "1.5rem" }}>{t("Choosing the trip shown on the other side swaps the two.")}</p>

      <ComparePair key={`${tripA.id}-${tripB.id}`} tripA={tripA} tripB={tripB} />
    </>
  );
}