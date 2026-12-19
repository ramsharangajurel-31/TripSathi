import { useState } from "react";
import { toast } from "react-toastify";
import { FiCloudRain, FiInfo } from "react-icons/fi";

import ErrorState from "../common/ErrorState";
import SkeletonLoader from "../common/SkeletonLoader";
import Badge from "../ui/Badge";
import Button from "../ui/Button";
import Card from "../ui/Card";
import useServerQuery from "../../hooks/useServerQuery";
import { refreshTrips } from "../../hooks/useTrips";
import { toApiError } from "../../services/api";
import { applyWeatherProposalRequest, fetchWeatherPlan } from "../../services/planningApi";
import { formatCurrency } from "../../utils/formatCurrency";
import useT from "../../hooks/useT";

const RATING = {
  good: { text: "Good", variant: "success" },
  caution: { text: "Take care", variant: "warning" },
  poor: { text: "Poor", variant: "danger" },
};

const STATUS_TEXT = {
  "too-far": "No forecast yet: forecasts reach 16 days ahead.",
  past: "These dates have passed.",
  "no-location": "No forecast: this destination has no known location yet.",
  unavailable: "The weather service could not be reached. Try again later.",
};

const describeProposal = (proposal) =>
  proposal.type === "move"
    ? `Move "${proposal.activity}" from day ${proposal.dayNumber} to day ${proposal.toDayNumber}.`
    : `Replace "${proposal.activity}" on day ${proposal.dayNumber} with "${proposal.replacement}".`;

/**
 * Weather check for a saved trip: a rating for each day inside the 16-day forecast,
 * and suggested changes for poor days. Nothing changes until the traveller presses
 * "Apply", which saves a new version that can be restored. Weather is never part of the cost.
 */
export default function WeatherCheck({ trip, onApplied }) {
  const { t } = useT();
  const { data, loading, error, reload } = useServerQuery(`${trip.id}:${trip.version}`, (signal) =>
    fetchWeatherPlan(trip.id, signal)
  );
  const [applying, setApplying] = useState(null);

  const apply = async (proposal) => {
    setApplying(proposal.id);
    try {
      await applyWeatherProposalRequest(trip.id, trip.version, proposal.id);
      toast.success(t("Change saved as a new version. You can restore the old plan from the version history."));
      refreshTrips();
      onApplied();
    } catch (failure) {
      const info = toApiError(failure);
      toast.error(
        info.code === "PROPOSAL_STALE" || info.code === "VERSION_CONFLICT"
          ? "The forecast or the plan has changed. Showing the latest suggestions."
          : info.message
      );
      if (info.code === "PROPOSAL_STALE" || info.code === "VERSION_CONFLICT") onApplied();
    } finally {
      setApplying(null);
    }
  };

  if (!data) {
    return (
      <Card title={t("Weather check")} headingLevel="h2">
        {loading && <SkeletonLoader variant="list" rows={2} />}
        {error && <ErrorState title={t("Could not check the weather")} message={error.message} onRetry={reload} />}
      </Card>
    );
  }

  const rated = data.days.filter((day) => day.rating);
  const unavailable = data.destinations.filter((place) => place.status !== "forecast" && STATUS_TEXT[place.status]);

  return (
    <Card title={t("Weather check")} headingLevel="h2">
      {rated.length === 0 && <p className="results-note">{unavailable.length > 0 ? STATUS_TEXT[unavailable[0].status] : "No forecast for this trip."}</p>}

      {rated.length > 0 && (
        <ul className="risk__list">
          {rated.map((day) => (
            <li key={day.dayNumber} className="risk__item">
              <FiCloudRain aria-hidden="true" />
              <span>
                <Badge variant={RATING[day.rating].variant}>{RATING[day.rating].text}</Badge> Day {day.dayNumber} ({day.date})
                {day.reasons.length > 0 ? `: ${day.reasons.join(" ")}` : ": no weather problems forecast."}
              </span>
            </li>
          ))}
        </ul>
      )}

      {unavailable.length > 0 && rated.length > 0 && (
        <p className="risk__note">{unavailable.map((place) => `${place.name}: ${STATUS_TEXT[place.status]}`).join(" ")}</p>
      )}

      {data.proposals.length > 0 && (
        <div className="risk__permits">
          <h3>{t("Suggested changes")}</h3>
          <p className="risk__note">{t("Nothing changes unless you apply it. Each change is saved as a new version you can restore.")}</p>
          <ul className="weather-proposals">
            {data.proposals.map((proposal) => (
              <li key={proposal.id}>
                <p>{describeProposal(proposal)}</p>
                <p className="risk__note">
                  {proposal.reason}
                  {proposal.type === "swap" && proposal.costChange !== 0 && ` Cost change: ${proposal.costChange > 0 ? "+" : "-"}${formatCurrency(Math.abs(proposal.costChange))}.`}
                </p>
                <Button size="sm" variant="secondary" disabled={applying !== null} onClick={() => apply(proposal)}>
                  {applying === proposal.id ? "Applying…" : "Apply"}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="risk__note">
        <FiInfo aria-hidden="true" /> {data.notes.join(" ")} {data.disclaimer}
      </p>
    </Card>
  );
}
