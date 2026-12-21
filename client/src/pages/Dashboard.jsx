import { useMemo, useState } from "react";
import { toast } from "react-toastify";
import { FiCalendar, FiClock, FiPlus } from "react-icons/fi";

import PageHeader from "../components/common/PageHeader";
import ErrorState from "../components/common/ErrorState";
import SkeletonLoader from "../components/common/SkeletonLoader";
import Button from "../components/ui/Button";
import DashboardStats from "../components/dashboard/DashboardStats";
import FavoritesPreview from "../components/dashboard/FavoritesPreview";
import GetReadyCard from "../components/dashboard/GetReadyCard";
import JourneyMap from "../components/dashboard/JourneyMap";
import SeasonNow from "../components/dashboard/SeasonNow";
import FestivalCalendar from "../components/common/FestivalCalendar";
import TravelBadges from "../components/dashboard/TravelBadges";
import NextTripCard from "../components/dashboard/NextTripCard";
import TravelPreferences from "../components/dashboard/TravelPreferences";
import TripListCard from "../components/dashboard/TripListCard";
import SharedTrips from "../components/dashboard/SharedTrips";
import RecommendedDestinations from "../components/dashboard/RecommendedDestinations";
import useAuth from "../hooks/useAuth";
import useDestinations from "../hooks/useDestinations";
import useFavorites from "../hooks/useFavorites";
import usePageTitle from "../hooks/usePageTitle";
import useTrips from "../hooks/useTrips";
import { DASHBOARD_PATHS } from "../data/dashboardData";
import VerifyEmailBanner from "../components/dashboard/VerifyEmailBanner";
import { getBadges } from "../utils/badges";
import { countPlacesPlanned, getProvinceCounts, pickNextTrip } from "../utils/dashboardStats";
import { diffInDays, todayISO } from "../utils/formatDate";
import { getRecommendedDestinations } from "../utils/recommendations";
import useRecommendations from "../hooks/useRecommendations";
import { INTERESTS } from "../data/destinations";
import { TRIP_STATUS, getTripStatus } from "../utils/tripUtils";
import useT from "../hooks/useT";

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

const dismissedKey = (userId) => `tripsathi.welcomeQuestions.${userId}`;

const wasDismissed = (userId) => {
  try {
    return window.localStorage.getItem(dismissedKey(userId)) === "1";
  } catch {
    return false;
  }
};

/**
 * Traveler dashboard overview: the next trip with a countdown, four numbers,
 * the trip lists, and (beside them) favourite places and suggestions.
 * Season, festivals, the journey map and badges come last: they are context, not tasks.
 * A new user is first asked what they like, once; "Not now" hides the
 * questions for good (they stay in Profile).
 */
export default function Dashboard() {
  const { t } = useT();
  usePageTitle(t("Dashboard"));

  const { user } = useAuth();
  const { trips, savedTrips, loading, error, reload } = useTrips();
  const { destinations } = useDestinations();
  const { slugs: favoriteSlugs } = useFavorites();
  const [dismissed, setDismissed] = useState(() => wasDismissed(user.id));

  const firstName = user.fullName.trim().split(/\s+/)[0];
  const needsWelcome = !dismissed && !(user.travelPreferences?.interests?.length > 0);

  const closeWelcome = () => {
    try {
      window.localStorage.setItem(dismissedKey(user.id), "1");
    } catch {
      // Storage is blocked: the questions simply close for this visit.
    }
    setDismissed(true);
  };

  const upcomingTrips = useMemo(
    () =>
      trips
        .filter((trip) => getTripStatus(trip) !== TRIP_STATUS.completed)
        .sort((a, b) => a.departureDate.localeCompare(b.departureDate)),
    [trips]
  );

  const pastTrips = useMemo(
    () =>
      trips
        .filter((trip) => getTripStatus(trip) === TRIP_STATUS.completed)
        .sort((a, b) => b.returnDate.localeCompare(a.returnDate))
        .slice(0, 3),
    [trips]
  );

  // The server ranks the places and gives the reasons. If it cannot be reached,
  // the older rule in the browser (interests only) is used instead.
  const suggestions = useRecommendations();
  const recommendations = useMemo(() => {
    if (suggestions.error || suggestions.loading) {
      return getRecommendedDestinations(trips, destinations, 3, user.travelPreferences).map(({ destination, matchedInterests }) => ({
        destination,
        reasons: matchedInterests.length > 0 ? [{ type: "interest", labels: matchedInterests }] : [],
      }));
    }
    const labelOf = Object.fromEntries(INTERESTS.map((interest) => [interest.id, interest.label]));
    return suggestions.items
      .map(({ slug, reasons }) => ({
        destination: destinations.find((item) => item.id === slug),
        reasons: reasons.map((reason) => ({ type: reason.type, labels: (reason.interests ?? []).map((id) => labelOf[id] || id) })),
      }))
      .filter((item) => item.destination)
      .slice(0, 3);
  }, [suggestions.error, suggestions.loading, suggestions.items, trips, destinations, user.travelPreferences]);

  const hideSuggestion = async (id) => {
    const result = await suggestions.hide(id);
    if (!result.ok) toast.error(result.error);
  };

  const provinceCounts = useMemo(() => getProvinceCounts(trips, destinations), [trips, destinations]);
  const provincesPlanned = useMemo(() => [...provinceCounts.values()].filter((count) => count > 0).length, [provinceCounts]);
  const next = useMemo(() => pickNextTrip(trips, todayISO(), diffInDays), [trips]);

  const badges = useMemo(
    () =>
      getBadges({
        trips: trips.length,
        placesPlanned: countPlacesPlanned(trips),
        provincesPlanned,
        favoriteCount: favoriteSlugs.length,
        completedTrips: trips.filter((trip) => getTripStatus(trip) === TRIP_STATUS.completed).length,
      }),
    [trips, provincesPlanned, favoriteSlugs]
  );

  return (
    <>
      <PageHeader
        title={`${getGreeting()}, ${firstName}`}
        subtitle={t("Your trips and plans at a glance.")}
        actions={
          <Button to={DASHBOARD_PATHS.createTrip} leftIcon={<FiPlus />}>{t("New trip")}</Button>
        }
      />

      <VerifyEmailBanner />

      {needsWelcome && (
        <div className="dashboard-section">
          <TravelPreferences welcome onDone={closeWelcome} />
        </div>
      )}

      {error ? (
        <ErrorState title={t("Could not load your trips")} message={error.message} onRetry={reload} />
      ) : loading ? (
        <SkeletonLoader variant="list" rows={4} />
      ) : (
        <>
          <div className="dashboard-section">
            <NextTripCard trips={trips} />
          </div>

          {next && (
            <div className="dashboard-section">
              <GetReadyCard key={next.trip.id} trip={next.trip} state={next.state} />
            </div>
          )}

          <DashboardStats
            totalTrips={trips.length}
            savedTrips={savedTrips.length}
            upcomingTrips={upcomingTrips.length}
            provincesPlanned={provincesPlanned}
          />

          <div className="dashboard-grid">
            <div className="dashboard-grid__main">
              <SharedTrips />

              <TripListCard
                title={t("Upcoming trips")}
                trips={upcomingTrips}
                showCountdown
                actions={
                  <Button to={DASHBOARD_PATHS.savedTrips} variant="ghost" size="sm">{t("View saved trips")}</Button>
                }
                empty={{
                  icon: <FiCalendar />,
                  title: "No upcoming trips",
                  message: "Create an itinerary to see your plans, costs and countdown here.",
                  actionLabel: "Create a trip",
                  actionTo: DASHBOARD_PATHS.createTrip,
                }}
              />

              {pastTrips.length > 0 && (
                <TripListCard
                  title={t("Past trips")}
                  trips={pastTrips}
                  empty={{
                    icon: <FiClock />,
                    title: "No past trips",
                    message: "Trips you have completed will appear here.",
                  }}
                />
              )}
            </div>

            <aside className="dashboard-grid__aside" aria-label={t("Favourites and suggestions")}>
              <RecommendedDestinations
                recommendations={recommendations}
                hiddenCount={suggestions.error ? 0 : suggestions.hidden.length}
                onHide={suggestions.error ? undefined : hideSuggestion}
                onShowAll={suggestions.error ? undefined : suggestions.showAll}
              />
              <FavoritesPreview />
            </aside>
          </div>

          <div className="dashboard-section">
            <SeasonNow destinations={destinations} />
          </div>

          <div className="dashboard-section">
            <FestivalCalendar planPath={DASHBOARD_PATHS.createTrip} compact />
          </div>

          <div className="dash-duo">
            <JourneyMap counts={provinceCounts} />
            <TravelBadges badges={badges} />
          </div>
        </>
      )}
    </>
  );
}
