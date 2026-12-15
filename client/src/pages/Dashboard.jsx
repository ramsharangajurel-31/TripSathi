import { useMemo, useState } from "react";
import { FiCalendar, FiClock, FiPlus } from "react-icons/fi";

import PageHeader from "../components/common/PageHeader";
import ErrorState from "../components/common/ErrorState";
import SkeletonLoader from "../components/common/SkeletonLoader";
import Button from "../components/ui/Button";
import DashboardStats from "../components/dashboard/DashboardStats";
import FavoritesPreview from "../components/dashboard/FavoritesPreview";
import NextTripCard from "../components/dashboard/NextTripCard";
import TravelPreferences from "../components/dashboard/TravelPreferences";
import TripListCard from "../components/dashboard/TripListCard";
import RecommendedDestinations from "../components/dashboard/RecommendedDestinations";
import useAuth from "../hooks/useAuth";
import useDestinations from "../hooks/useDestinations";
import usePageTitle from "../hooks/usePageTitle";
import useTrips from "../hooks/useTrips";
import { DASHBOARD_PATHS } from "../data/dashboardData";
import { getProvincesPlanned } from "../utils/dashboardStats";
import { getRecommendedDestinations } from "../utils/recommendations";
import { TRIP_STATUS, getTripStatus } from "../utils/tripUtils";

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
 * A new user is first asked what they like, once; "Not now" hides the
 * questions for good (they stay in Profile).
 */
export default function Dashboard() {
  usePageTitle("Dashboard");

  const { user } = useAuth();
  const { trips, savedTrips, loading, error, reload } = useTrips();
  const { destinations } = useDestinations();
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

  const recommendations = useMemo(
    () => getRecommendedDestinations(trips, destinations, 3, user.travelPreferences),
    [trips, destinations, user.travelPreferences]
  );

  const provincesPlanned = useMemo(() => getProvincesPlanned(trips, destinations).size, [trips, destinations]);

  return (
    <>
      <PageHeader
        title={`${getGreeting()}, ${firstName}`}
        subtitle="Your trips and plans at a glance."
        actions={
          <Button to={DASHBOARD_PATHS.createTrip} leftIcon={<FiPlus />}>
            New trip
          </Button>
        }
      />

      {needsWelcome && (
        <div className="dashboard-section">
          <TravelPreferences welcome onDone={closeWelcome} />
        </div>
      )}

      {error ? (
        <ErrorState title="Could not load your trips" message={error.message} onRetry={reload} />
      ) : loading ? (
        <SkeletonLoader variant="list" rows={4} />
      ) : (
        <>
          <div className="dashboard-section">
            <NextTripCard trips={trips} />
          </div>

          <DashboardStats
            totalTrips={trips.length}
            savedTrips={savedTrips.length}
            upcomingTrips={upcomingTrips.length}
            provincesPlanned={provincesPlanned}
          />

          <div className="dashboard-grid">
            <div className="dashboard-grid__main">
              <TripListCard
                title="Upcoming trips"
                trips={upcomingTrips}
                showCountdown
                actions={
                  <Button to={DASHBOARD_PATHS.savedTrips} variant="ghost" size="sm">
                    View saved trips
                  </Button>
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
                  title="Past trips"
                  trips={pastTrips}
                  empty={{
                    icon: <FiClock />,
                    title: "No past trips",
                    message: "Trips you have completed will appear here.",
                  }}
                />
              )}
            </div>

            <aside className="dashboard-grid__aside" aria-label="Favourites and suggestions">
              <RecommendedDestinations recommendations={recommendations} />
              <FavoritesPreview />
            </aside>
          </div>
        </>
      )}
    </>
  );
}
