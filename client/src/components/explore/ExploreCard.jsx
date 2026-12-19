import { Link } from "react-router-dom";
import { FiClock, FiMapPin, FiStar } from "react-icons/fi";

import FavoriteButton from "../common/FavoriteButton";
import SafeImage from "../common/SafeImage";
import Badge from "../ui/Badge";
import Card from "../ui/Card";
import { getDailyCost } from "../../data/destinations";
import { formatCurrency } from "../../utils/formatCurrency";
import useT from "../../hooks/useT";

/**
 * A destination in the "Explore Nepal" grid. The whole card is a link to the
 * destination's page. Costs are the budget-level ESTIMATE per person per day.
 */
export default function ExploreCard({ destination }) {
  const { t } = useT();
  const place = [destination.district, destination.province].filter(Boolean).join(", ");

  return (
    <div className="favorite-host">
    <Card
      as={Link}
      to={`/destinations/${destination.id}`}
      hover
      padded={false}
      className="destination-card"
      aria-label={`${destination.name}, ${place}`}
      media={
        <>
          <SafeImage
            src={destination.image}
            alt={`${destination.name}, Nepal`}
            fallbackLabel={destination.name}
          />
          {destination.rating > 0 && (
            <span className="destination-card__rating">
              <FiStar size={12} aria-hidden="true" />
              <span className="sr-only">{t("Rated")}</span>
              {destination.rating.toFixed(1)}
            </span>
          )}
        </>
      }
    >
      <div className="destination-card__body">
        {destination.category && <Badge variant="primary">{destination.category}</Badge>}
        <h3 className="destination-card__name">{destination.name}</h3>
        <p className="destination-card__province">
          <FiMapPin size={14} aria-hidden="true" />
          {place}
        </p>
        <p className="destination-card__tagline">{destination.tagline}</p>

        <div className="destination-card__footer">
          <span className="destination-card__price">
            <small>{t("From about")}</small>
            {formatCurrency(getDailyCost(destination, "budget"))}
            <small>{t("/ person / day")}</small>
          </span>
          <span className="destination-card__days">
            <FiClock size={14} aria-hidden="true" />
            {destination.recommendedDays} {destination.recommendedDays === 1 ? "day" : "days"}
          </span>
        </div>
      </div>
    </Card>
    <FavoriteButton slug={destination.id} name={destination.name} />
    </div>
  );
}
