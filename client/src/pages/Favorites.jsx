import { useMemo } from "react";
import { Link } from "react-router-dom";
import { FiHeart, FiMapPin } from "react-icons/fi";

import EmptyState from "../components/common/EmptyState";
import ErrorState from "../components/common/ErrorState";
import FavoriteButton from "../components/common/FavoriteButton";
import PageHeader from "../components/common/PageHeader";
import SafeImage from "../components/common/SafeImage";
import SkeletonLoader from "../components/common/SkeletonLoader";
import Button from "../components/ui/Button";
import Card from "../components/ui/Card";
import { DASHBOARD_PATHS } from "../data/dashboardData";
import { getDailyCost } from "../data/destinations";
import useDestinations from "../hooks/useDestinations";
import useFavorites from "../hooks/useFavorites";
import usePageTitle from "../hooks/usePageTitle";
import { formatCurrency } from "../utils/formatCurrency";
import useT from "../hooks/useT";

// A trip with many places is hard to read: the planner link carries at most this many.
const MAX_IN_TRIP = 6;

/**
 * Favourite places: the destinations the user saved with the heart, each with
 * a link to its page, and one button that starts a trip with the first few.
 */
export default function Favorites() {
  const { t } = useT();
  usePageTitle(t("Favourite places"));

  const { slugs, loading, error, reload } = useFavorites();
  const { loading: loadingDestinations, getById } = useDestinations();

  // Newest first. A place an administrator has hidden since is simply not shown.
  const places = useMemo(
    () => [...slugs].reverse().map((slug) => getById(slug)).filter(Boolean),
    [slugs, getById]
  );

  const tripLink = `${DASHBOARD_PATHS.createTrip}?destination=${places
    .slice(0, MAX_IN_TRIP)
    .map((place) => place.id)
    .join(",")}`;

  return (
    <>
      <PageHeader
        title={t("Favourite places")}
        subtitle={t("Places you saved with the heart. Start a trip from them any time.")}
        breadcrumbs={[{ label: "Dashboard", to: DASHBOARD_PATHS.home }, { label: "Favourite places" }]}
        actions={
          places.length > 0 ? (
            <Button to={tripLink} leftIcon={<FiHeart />}>
              {places.length > MAX_IN_TRIP ? `Plan a trip with the newest ${MAX_IN_TRIP}` : "Plan a trip with these"}
            </Button>
          ) : null
        }
      />

      {(loading || loadingDestinations) && <SkeletonLoader variant="card" count={3} />}

      {error && <ErrorState title={t("Could not load your favourites")} message={error.message} onRetry={reload} />}

      {!loading && !loadingDestinations && !error && places.length === 0 && (
        <EmptyState
          icon={<FiHeart />}
          title={t("No favourite places yet")}
          message={t("Tap the heart on any destination to keep it here.")}
          actionLabel="Explore Nepal"
          actionTo="/destinations"
        />
      )}

      {!loading && !loadingDestinations && !error && places.length > 0 && (
        <ul className="destination-grid">
          {places.map((place) => (
            <li key={place.id}>
              <div className="favorite-host">
                <Card
                  as={Link}
                  to={`/destinations/${place.id}`}
                  hover
                  padded={false}
                  className="destination-card"
                  aria-label={place.name}
                  media={<SafeImage src={place.image} alt={`${place.name}, Nepal`} fallbackLabel={place.name} />}
                >
                  <div className="destination-card__body">
                    <h3 className="destination-card__name">{place.name}</h3>
                    <p className="destination-card__province">
                      <FiMapPin size={14} aria-hidden="true" />
                      {[place.district, place.province].filter(Boolean).join(", ")}
                    </p>
                    <div className="destination-card__footer">
                      <span className="destination-card__price">
                        <small>{t("From about")}</small>
                        {formatCurrency(getDailyCost(place, "budget"))}
                        <small>{t("/ person / day")}</small>
                      </span>
                    </div>
                  </div>
                </Card>
                <FavoriteButton slug={place.id} name={place.name} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
