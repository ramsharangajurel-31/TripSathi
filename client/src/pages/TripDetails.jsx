import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "react-toastify";
import {
  FiBookmark,
  FiCheck,
  FiColumns,
  FiCopy,
  FiEdit2,
  FiInfo,
  FiSliders,
  FiTrash2,
} from "react-icons/fi";

import PageHeader from "../components/common/PageHeader";
import ErrorState from "../components/common/ErrorState";
import SkeletonLoader from "../components/common/SkeletonLoader";
import ConfirmDialog from "../components/common/ConfirmDialog";
import Button from "../components/ui/Button";
import Card from "../components/ui/Card";
import AlternativeSuggestions from "../components/trip/AlternativeSuggestions";
import BudgetOptimizer from "../components/trip/BudgetOptimizer";
import TripRisks from "../components/trip/TripRisks";
import BudgetBreakdown from "../components/trip/BudgetBreakdown";
import EditableItinerary from "../components/trip/EditableItinerary";
import PlanAgainModal from "../components/trip/PlanAgainModal";
import EditTripModal from "../components/trip/EditTripModal";
import ExportItinerary, { PrintHeader } from "../components/trip/ExportItinerary";
import RouteMap from "../components/trip/RouteMap";
import SpendingTracker from "../components/trip/SpendingTracker";
import ShareTrip from "../components/trip/ShareTrip";
import TripChecklist from "../components/trip/TripChecklist";
import TripReadiness from "../components/trip/TripReadiness";
import TripSectionNav from "../components/trip/TripSectionNav";
import TripHero from "../components/trip/TripHero";
import TripSummary from "../components/trip/TripSummary";
import VersionHistory from "../components/trip/VersionHistory";
import WeatherCheck from "../components/trip/WeatherCheck";
import WeatherSection from "../components/trip/WeatherSection";
import BudgetSensitivity from "../components/trip/BudgetSensitivity";
import ScenarioBoard from "../components/trip/ScenarioBoard";
import WhatIfSimulator from "../components/trip/WhatIfSimulator";
import usePageTitle from "../hooks/usePageTitle";
import useTrip from "../hooks/useTrip";
import { toApiError } from "../services/api";
import { DASHBOARD_PATHS } from "../data/dashboardData";
import { updateTripInfo } from "../utils/tripEditUtils";
import useT from "../hooks/useT";

/**
 * Itinerary results page at /dashboard/trips/:tripId.
 *
 * The server only returns trips that belong to the signed-in user: someone
 * else's trip id gives the same "not found" as a deleted one.
 *
 * Editing: "Edit details" opens a dialog; "Edit itinerary" switches the
 * daily plan into edit mode. Every change is saved on the server at once,
 * and the page shows what the server confirmed (including the new costs).
 * Below the plan: alternatives, the What-if simulator and the version history.
 */
export default function TripDetails() {
  const { tripId } = useParams();
  // `key` makes a different trip id start from a clean slate.
  return <TripDetailsView key={tripId} tripId={tripId} />;
}

function TripDetailsView({ tripId }) {
  const { t } = useT();
  const navigate = useNavigate();
  const { trip, status, error, reload, applyChange, toggleSaved, remove } = useTrip(tripId);

  const [editing, setEditing] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [againOpen, setAgainOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  usePageTitle(trip ? trip.title : status === "error" ? "Trip not found" : "Loading trip");

  // While a deletion finishes and the page navigates away, show nothing
  // instead of flashing "not found".
  if (deleting) return null;

  if (status === "loading") {
    return <SkeletonLoader variant="block" height={360} />;
  }

  if (status === "error") {
    const notFound = error.code === "TRIP_NOT_FOUND";

    return notFound ? (
      <ErrorState
        title={t("Trip not found")}
        message={t("This itinerary may have been deleted, or it belongs to a different account.")}
        secondaryLabel="Back to dashboard"
        secondaryTo={DASHBOARD_PATHS.home}
      />
    ) : (
      <ErrorState
        title={t("Could not load this trip")}
        message={error.message}
        onRetry={reload}
        secondaryLabel="Back to dashboard"
        secondaryTo={DASHBOARD_PATHS.home}
      />
    );
  }

  const handleToggleSaved = async () => {
    try {
      const updated = await toggleSaved();
      toast.success(updated.saved ? "Trip saved." : "Trip removed from saved trips.");
    } catch (failure) {
      toast.error(toApiError(failure).message);
    }
  };

  // Sends the change to the server; reports a refusal, or a clash with an
  // edit made in another tab (the page then shows the latest version).
  const save = async (updater, successMessage) => {
    const result = await applyChange(updater);

    if (result.ok) {
      if (successMessage) toast.success(successMessage);
    } else if (result.conflict) {
      toast.warning(t("This trip was changed somewhere else. The latest version is shown. Please repeat your change."));
    } else {
      toast.error(result.error);
    }
    return result;
  };

  // The message is shown only once the server has confirmed the change.
  const handleItineraryChange = (updater, successMessage) => save(updater, successMessage);

  const handleSaveDetails = async (values) => {
    const result = await save((current) => updateTripInfo(current, values), "Trip details updated.");
    if (result.ok) setDetailsOpen(false);
  };

  const handleDelete = async () => {
    setConfirmOpen(false);
    setDeleting(true);

    try {
      await remove();
      navigate(DASHBOARD_PATHS.home);
      toast.info(t("Trip deleted."));
    } catch (failure) {
      setDeleting(false);
      toast.error(toApiError(failure).message);
    }
  };

  const notes = trip.generationNotes || [];
  const hasPersonalText = Boolean(trip.description?.trim() || trip.notes?.trim());

  return (
    <>
      <PageHeader
        className="no-print"
        title={trip.title}
        subtitle={t("Your day-by-day plan with estimated costs.")}
        breadcrumbs={[
          { label: "Dashboard", to: DASHBOARD_PATHS.home },
          { label: trip.title },
        ]}
        actions={
          <>
            <Button
              variant="secondary"
              leftIcon={<FiSliders />}
              onClick={() => setDetailsOpen(true)}
            >{t("Edit details")}</Button>
            <Button
              variant={editing ? "accent" : "secondary"}
              leftIcon={editing ? <FiCheck /> : <FiEdit2 />}
              onClick={() => setEditing((previous) => !previous)}
              aria-pressed={editing}
            >
              {editing ? "Done editing" : "Edit itinerary"}
            </Button>
            <Button
              to={`${DASHBOARD_PATHS.compare}?a=${trip.id}`}
              variant="secondary"
              leftIcon={<FiColumns />}
            >{t("Compare")}</Button>
            <Button variant="secondary" leftIcon={<FiCopy />} onClick={() => setAgainOpen(true)}>{t("Plan again")}</Button>
            <ExportItinerary trip={trip} />
            <Button
              variant={trip.saved ? "secondary" : "primary"}
              leftIcon={<FiBookmark />}
              onClick={handleToggleSaved}
            >
              {trip.saved ? "Remove from saved" : "Save trip"}
            </Button>
            <Button
              variant="outline-danger"
              leftIcon={<FiTrash2 />}
              onClick={() => setConfirmOpen(true)}
            >{t("Delete")}</Button>
          </>
        }
      />

      <div className="results">
        <PrintHeader trip={trip} />

        <TripHero trip={trip} />

        <TripSummary trip={trip} />

        <TripSectionNav />

        {notes.length > 0 && (
          <div className="alert alert--info" role="note">
            <FiInfo className="alert__icon" size={18} aria-hidden="true" />
            <div>
              <p className="font-semibold">{t("Things to know about this plan")}</p>
              <ul>
                {notes.map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
              {trip.editedAt && (
                <p className="text-sm" style={{ marginTop: "0.5rem" }}>{t("These notes were written when the plan was first created. You have edited it since, so the costs and budget figures on this page are the current ones.")}</p>
              )}
            </div>
          </div>
        )}

        <div id="trip-budget" className="results__section">
          <BudgetBreakdown trip={trip} />
        </div>

        <div id="trip-risks" className="results__section">
          <TripRisks trip={trip} />
        </div>

        <div id="trip-itinerary" className="results__section">
          <EditableItinerary trip={trip} editing={editing} onChange={handleItineraryChange} />
        </div>

        <div id="trip-map" className="results__section">
          <RouteMap trip={trip} />
        </div>

        <div id="trip-weather" className="results__section results__section--stack">
          <WeatherCheck trip={trip} onApplied={reload} />

          <WeatherSection trip={trip} />
        </div>

        <div id="trip-readiness" className="no-print results__section">
          <TripReadiness trip={trip} />
        </div>

        <div id="trip-packing" className="results__section">
          <TripChecklist trip={trip} />
        </div>

        <div id="trip-spending" className="no-print results__section">
          <SpendingTracker trip={trip} />
        </div>

        <div id="trip-share" className="no-print results__section">
          <ShareTrip trip={trip} />
        </div>

        <div id="trip-improve" className="no-print results__section">
          <BudgetOptimizer trip={trip} />
        </div>

        <div className="no-print">
          <AlternativeSuggestions trip={trip} />
        </div>

        <div id="trip-what-if" className="no-print results__section">
          {/* The key changes with every edit, so the simulator never works from outdated figures. */}
          <WhatIfSimulator key={trip.version} trip={trip} />
        </div>

        <div className="no-print">
          <BudgetSensitivity trip={trip} />
        </div>

        <div className="no-print">
          <ScenarioBoard key={trip.version} trip={trip} />
        </div>

        <div id="trip-history" className="no-print results__section">
          <VersionHistory trip={trip} onRestored={reload} />
        </div>

        {hasPersonalText && (
          <Card title={t("Your notes")} headingLevel="h2">
            {trip.description?.trim() && (
              <p>
                <strong>{t("Your description:")}</strong>
                {trip.description}
              </p>
            )}
            {trip.notes?.trim() && (
              <p style={trip.description?.trim() ? { marginTop: "0.75rem" } : undefined}>
                <strong>{t("Notes:")}</strong>
                {trip.notes}
              </p>
            )}
          </Card>
        )}
      </div>

      {againOpen && <PlanAgainModal trip={trip} onClose={() => setAgainOpen(false)} />}

      {detailsOpen && (
        <EditTripModal
          trip={trip}
          onSave={handleSaveDetails}
          onClose={() => setDetailsOpen(false)}
        />
      )}

      <ConfirmDialog
        isOpen={confirmOpen}
        title={t("Delete this trip?")}
        message={t("This itinerary will be permanently removed from your account. This cannot be undone.")}
        confirmLabel={t("Delete trip")}
        onConfirm={handleDelete}
        onCancel={() => setConfirmOpen(false)}
      />
    </>
  );
}