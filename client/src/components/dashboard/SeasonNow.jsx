import { Link } from "react-router-dom";
import { FiArrowRight } from "react-icons/fi";

import FavoriteButton from "../common/FavoriteButton";
import SafeImage from "../common/SafeImage";
import Card from "../ui/Card";
import { DASHBOARD_PATHS } from "../../data/dashboardData";
import { MONTH_NAMES, currentMonthInNepal, inSeason } from "../../utils/season";
import useT from "../../hooks/useT";

const SHOWN = 4;

/** Places whose best season covers this month, each with a heart and a way to plan it. */
export default function SeasonNow({ destinations }) {
  const { t } = useT();
  const month = currentMonthInNepal();

  const picks = destinations
    .filter((destination) => inSeason(destination.bestSeason, month) === true)
    .sort((a, b) => Number(b.popular) - Number(a.popular) || (b.rating ?? 0) - (a.rating ?? 0) || a.name.localeCompare(b.name))
    .slice(0, SHOWN);

  if (picks.length === 0) return null;

  return (
    <Card
      title={`Best to visit in ${MONTH_NAMES[month]}`}
      headingLevel="h2"
      actions={
        <Link to="/destinations" className="season-now__all">{t("All places")}<FiArrowRight aria-hidden="true" />
        </Link>
      }
    >
      <ul className="season-now">
        {picks.map((place) => (
          <li key={place.id} className="season-now__item favorite-host">
            <Link to={`/destinations/${place.id}`} className="season-now__media" aria-label={`${place.name}, details`}>
              <SafeImage src={place.image} alt="" fallbackLabel={place.name} />
            </Link>
            <FavoriteButton slug={place.id} name={place.name} />
            <strong className="season-now__name">{place.name}</strong>
            <span className="season-now__season">{place.bestSeason}</span>
            <Link to={`${DASHBOARD_PATHS.createTrip}?destination=${place.id}`} className="season-now__plan">{t("Plan this")}</Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
