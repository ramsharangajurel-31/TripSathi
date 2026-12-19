import { Link } from "react-router-dom";
import { FiArrowRight, FiClock, FiMapPin, FiStar } from "react-icons/fi";

import ErrorState from "../common/ErrorState";
import SafeImage from "../common/SafeImage";
import SkeletonLoader from "../common/SkeletonLoader";
import Button from "../ui/Button";
import Badge from "../ui/Badge";
import Card from "../ui/Card";
import {
  ESTIMATE_DISCLAIMER,
  INTERESTS,
  getDailyCost,
} from "../../data/destinations";
import WeatherNow from "../common/WeatherNow";
import useDestinations from "../../hooks/useDestinations";
import { formatCurrency } from "../../utils/formatCurrency";
import useT from "../../hooks/useT";

const INTEREST_LABELS = Object.fromEntries(
  INTERESTS.map((interest) => [interest.id, interest.label])
);

const MAX_TAGS = 2;

function DestinationCard({ destination }) {
  const { t } = useT();
  const startingCost = getDailyCost(destination, "budget");
  const tags = destination.interests.slice(0, MAX_TAGS);

  return (
    <Card
      as={Link}
      to={`/plan?destination=${destination.id}`}
      hover
      padded={false}
      className="destination-card"
      aria-label={`Plan a trip to ${destination.name}`}
      media={
        <>
          <SafeImage
            src={destination.image}
            alt={`${destination.name}, Nepal`}
            fallbackLabel={destination.name}
          />
          <span className="destination-card__rating">
            <FiStar size={12} aria-hidden="true" />
            <span className="sr-only">{t("Rated")}</span>
            {destination.rating.toFixed(1)}
          </span>
        </>
      }
    >
      <div className="destination-card__body">
        <h3 className="destination-card__name">{destination.name}</h3>
        <p className="destination-card__province">
          <FiMapPin size={14} aria-hidden="true" />
          {destination.province}
        </p>
        <p className="destination-card__tagline">{destination.tagline}</p>
        <WeatherNow destinationId={destination.id} className="destination-card__province" />

        <div className="destination-card__tags">
          {tags.map((id) => (
            <Badge key={id} variant="primary">
              {INTEREST_LABELS[id] || id}
            </Badge>
          ))}
        </div>

        <div className="destination-card__footer">
          <span className="destination-card__price">
            <span className="destination-card__price-main">From {formatCurrency(startingCost)}</span>
            <small>{t("per person, per day")}</small>
          </span>
          <span className="destination-card__days">
            <FiClock size={14} aria-hidden="true" />
            {destination.recommendedDays} days
          </span>
        </div>
      </div>
    </Card>
  );
}

/**
 * "Popular destinations" section of the home page.
 * Data: destinations flagged `popular` by the server (GET /api/destinations).
 * The section id lets the navbar link "/#destinations" scroll here.
 */
export default function PopularDestinations() {
  const { t } = useT();
  const { destinations, loading, error, reload } = useDestinations();
  const popular = destinations.filter((destination) => destination.popular);

  if (!loading && !error && popular.length === 0) return null;

  return (
    <section id="destinations" className="section" aria-labelledby="popular-title">
      <div className="container">
        <div className="section-header">
          <span className="section-header__eyebrow">{t("Popular destinations")}</span>
          <h2 id="popular-title" className="section-header__title">{t("Where travelers start in Nepal")}</h2>
          <p className="section-header__subtitle">{t("Well-loved places with good facilities, ideal for a first itinerary. Select one to begin planning.")}</p>
        </div>

        {loading && <SkeletonLoader variant="card" count={3} />}

        {error && (
          <ErrorState
            title={t("Could not load destinations")}
            message={error.message}
            onRetry={reload}
          />
        )}

        {!loading && !error && (
          <ul className="destination-grid">
            {popular.map((destination) => (
              <li key={destination.id}>
                <DestinationCard destination={destination} />
              </li>
            ))}
          </ul>
        )}

        <p className="estimate-note">{ESTIMATE_DISCLAIMER}</p>

        <div className="section-footer">
          <Button
            to="/plan"
            variant="secondary"
            rightIcon={<FiArrowRight />}
          >{t("Plan a custom trip")}</Button>
        </div>
      </div>
    </section>
  );
}