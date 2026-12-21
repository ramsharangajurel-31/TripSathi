import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "react-toastify";
import { FiArrowLeft, FiBookmark, FiInfo, FiLogIn, FiUserPlus } from "react-icons/fi";

import TripTemplates from "../components/common/TripTemplates";
import AccountBenefits from "../components/common/AccountBenefits";
import Button from "../components/ui/Button";
import Card from "../components/ui/Card";
import BudgetBreakdown from "../components/trip/BudgetBreakdown";
import ItineraryTimeline from "../components/trip/ItineraryTimeline";
import RouteMap from "../components/trip/RouteMap";
import TripForm from "../components/trip/TripForm";
import TripSummary from "../components/trip/TripSummary";
import { tripPath } from "../data/dashboardData";
import { STORAGE_KEYS } from "../data/demoUsers";
import useLocalStorage from "../hooks/UseLocalStorage";
import useAuth from "../hooks/useAuth";
import useSeo from "../hooks/useSeo";
import { refreshTrips } from "../hooks/useTrips";
import { toApiError } from "../services/api";
import { createTripRequest } from "../services/tripsApi";
import { toTripBody } from "../utils/tripPayload";
import useT from "../hooks/useT";

// Where "Create account" and "Log in" send the visitor back to. On arrival the
// plan they just made is saved for them (see the effect in PlanTrip).
const FINISH_PATH = "/plan?finish=1";

/**
 * Plan a trip without an account. The visitor answers the same five steps and
 * sees the full itinerary, the cost and the route. An account is asked for only
 * to SAVE it. The answers stay on this device, so after signing up the same
 * trip is waiting in the dashboard planner.
 *
 * Reads two optional URL parameters once: ?q=<text> and ?destination=<slug>.
 */
export default function PlanTrip() {
  const { t } = useT();
  useSeo({
    title: t("Plan your trip to Nepal"),
    description:
      t("Plan a trip to Nepal in minutes: choose where you start, your places, dates and budget, and see a day-by-day itinerary with a cost estimate. No account needed."),
  });

  const navigate = useNavigate();
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [initialParams] = useState(() => ({
    q: searchParams.get("q") || "",
    destination: searchParams.get("destination") || "",
    template: searchParams.get("template") || "",
  }));
  const [result, setResult] = useState(null); // { plan, values }
  const [saving, setSaving] = useState(false);

  const [guestDraft, , clearGuestDraft] = useLocalStorage(`${STORAGE_KEYS.tripDraft}.guest`, null);
  const [finishing, setFinishing] = useState(() => searchParams.get("finish") === "1");
  const finishStarted = useRef(false);

  useEffect(() => {
    if (searchParams.has("q") || searchParams.has("destination") || searchParams.has("template") || searchParams.has("finish")) {
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  // Coming back from sign-up or login: save the plan they made as a visitor,
  // then open it. If that cannot be done (no plan kept, or the server says a
  // date is now in the past), they see the form with their answers instead.
  useEffect(() => {
    if (!finishing || !user || finishStarted.current) return;
    finishStarted.current = true;

    if (!guestDraft?.values) return;

    createTripRequest(toTripBody(guestDraft.values))
      .then((trip) => {
        refreshTrips();
        toast.success(t("Welcome! Your trip is saved."));
        navigate(tripPath(trip.id), { replace: true });
        clearGuestDraft();
      })
      .catch((error) => {
        toast.error(`${toApiError(error).message} ${t("Your answers are still here.")}`);
        setFinishing(false);
      });
  }, [finishing, user, guestDraft, clearGuestDraft, navigate, t]);

  const save = async () => {
    setSaving(true);
    try {
      const trip = await createTripRequest(toTripBody(result.values));
      refreshTrips();
      toast.success(t("Trip saved."));
      navigate(tripPath(trip.id));
    } catch (error) {
      toast.error(toApiError(error).message);
      setSaving(false);
    }
  };

  const saveCard = (
    <Card>
      <div className="plan-save">
        <div>
          <h2 className="plan-save__title">{user ? "Keep this trip" : "Want to keep this trip?"}</h2>
          <p className="plan-save__text">
            {user
              ? "Save it to your trips to edit the days, compare it with other plans and try what-if changes."
              : "Create a free account to save it, edit the days, compare plans and try what-if changes. Your answers are kept on this device, so nothing needs to be typed again."}
          </p>
        </div>
        <div className="plan-save__actions">
          {user ? (
            <Button leftIcon={<FiBookmark />} onClick={save} loading={saving}>{t("Save to my trips")}</Button>
          ) : (
            <>
              <Button to="/register" state={{ from: FINISH_PATH }} leftIcon={<FiUserPlus />}>{t("Create a free account")}</Button>
              <Button to="/login" state={{ from: FINISH_PATH }} variant="secondary" leftIcon={<FiLogIn />}>{t("Log in")}</Button>
            </>
          )}
        </div>
      </div>
    </Card>
  );

  if (finishing && user && guestDraft?.values) {
    return (
      <div className="container plan-page" role="status" aria-live="polite">
        <p className="plan-page__title">{t("Saving your trip…")}</p>
      </div>
    );
  }

  if (result) {
    const { plan } = result;
    const notes = plan.generationNotes || [];

    return (
      <div className="container plan-page">
        <div className="plan-page__bar">
          <Button variant="ghost" leftIcon={<FiArrowLeft />} onClick={() => setResult(null)}>{t("Change my answers")}</Button>
          <h1 className="plan-page__title">{plan.title}</h1>
        </div>

        <div className="results">
          {saveCard}

          <TripSummary trip={plan} />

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
              </div>
            </div>
          )}

          <BudgetBreakdown trip={plan} />
          <ItineraryTimeline trip={plan} />
          <RouteMap trip={plan} />

          {saveCard}
        </div>

        <AccountBenefits from={FINISH_PATH} />
      </div>
    );
  }

  return (
    <div className="container plan-page">
      <header className="plan-page__intro">
        <h1 className="plan-page__title">{t("Plan your trip")}</h1>
        <p>
          Answer a few questions and see a day-by-day itinerary with a cost estimate. No account is needed to look.{" "}
          {!user && (
            <>{t("Already have one?")}{" "}<Link to="/login">{t("Log in")}</Link>.
            </>
          )}
        </p>
      </header>

      <TripTemplates target="/plan" compact />

      <TripForm initialParams={initialParams} guest onGuestPlan={(plan, values) => setResult({ plan, values })} />
    </div>
  );
}
