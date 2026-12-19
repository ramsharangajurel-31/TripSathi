import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { FiCompass, FiCopy } from "react-icons/fi";

import AccountBenefits from "../components/common/AccountBenefits";
import ErrorState from "../components/common/ErrorState";
import SkeletonLoader from "../components/common/SkeletonLoader";
import BudgetBreakdown from "../components/trip/BudgetBreakdown";
import ExportItinerary, { PrintHeader } from "../components/trip/ExportItinerary";
import CopySharedTripModal from "../components/trip/CopySharedTripModal";
import ItineraryTimeline from "../components/trip/ItineraryTimeline";
import RouteMap from "../components/trip/RouteMap";
import TripHero from "../components/trip/TripHero";
import TripSummary from "../components/trip/TripSummary";
import Button from "../components/ui/Button";
import useAuth from "../hooks/useAuth";
import useSeo from "../hooks/useSeo";
import useServerQuery from "../hooks/useServerQuery";
import { fetchSharedTrip } from "../services/shareApi";
import useT from "../hooks/useT";

/**
 * A trip someone shared by link, at /shared/:token. Read-only, no account
 * needed. Search engines are told not to list it.
 */
export default function SharedTrip() {
  const { t } = useT();
  const { token } = useParams();
  const location = useLocation();
  const { isAuthenticated } = useAuth();
  const [copyOpen, setCopyOpen] = useState(false);
  const { data: trip, loading, error, reload } = useServerQuery(token, (signal) => fetchSharedTrip(token, signal));

  useSeo({ title: trip ? trip.title : "Shared trip", description: "A trip plan shared with you on TripSathi." });

  // A shared link is private: ask search engines to leave it out.
  useEffect(() => {
    const tag = document.createElement("meta");
    tag.name = "robots";
    tag.content = "noindex, nofollow";
    document.head.appendChild(tag);
    return () => tag.remove();
  }, []);

  if (loading && !trip) {
    return (
      <div className="container plan-page">
        <SkeletonLoader variant="block" height={360} />
      </div>
    );
  }

  if (error) {
    const gone = error.code === "SHARE_NOT_FOUND";
    return (
      <div className="container plan-page">
        <ErrorState
          title={gone ? "This link does not work" : "Could not load this trip"}
          message={gone ? "The owner may have stopped sharing it, or the link is not complete." : error.message}
          onRetry={gone ? undefined : reload}
          secondaryLabel="Plan your own trip"
          secondaryTo="/plan"
        />
      </div>
    );
  }

  if (!trip) return null;

  return (
    <div className="container plan-page">
      <div className="plan-page__bar no-print">
        <h1 className="plan-page__title">{trip.title}</h1>
        <div className="plan-page__actions">
          {isAuthenticated ? (
            <Button leftIcon={<FiCopy />} onClick={() => setCopyOpen(true)}>{t("Copy this trip")}</Button>
          ) : (
            <Button to="/register" state={{ from: location }} leftIcon={<FiCopy />}>{t("Sign up to copy this trip")}</Button>
          )}
          <ExportItinerary trip={trip} />
        </div>
      </div>

      <div className="results">
        <PrintHeader trip={trip} />
        <TripHero trip={trip} />
        <TripSummary trip={trip} />
        <BudgetBreakdown trip={trip} />
        <ItineraryTimeline trip={trip} />
        <RouteMap trip={trip} />

        <div className="plan-save no-print">
          <div>
            <h2 className="plan-save__title">{t("Plan your own trip")}</h2>
            <p>{t("Tell TripSathi your budget and days and see an itinerary with its cost. No account needed.")}</p>
          </div>
          <Button to="/plan" leftIcon={<FiCompass />}>{t("Plan a trip")}</Button>
        </div>
      </div>

      {!isAuthenticated && (
        <p className="shared-login no-print">{t("Already have an account?")}{" "}<Link to="/login" state={{ from: location }}>{t("Log in to copy this trip")}</Link>.
        </p>
      )}

      <div className="no-print">
        <AccountBenefits from="/plan" />
      </div>

      {copyOpen && <CopySharedTripModal token={token} trip={trip} onClose={() => setCopyOpen(false)} />}
    </div>
  );
}
