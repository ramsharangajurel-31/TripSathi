import { Link } from "react-router-dom";
import { FiArrowRight, FiHeart } from "react-icons/fi";

import SafeImage from "../common/SafeImage";
import Button from "../ui/Button";
import Card from "../ui/Card";
import { DASHBOARD_PATHS } from "../../data/dashboardData";
import useDestinations from "../../hooks/useDestinations";
import useFavorites from "../../hooks/useFavorites";
import useT from "../../hooks/useT";

const SHOWN = 4;

/** The newest favourite places, with a link to all of them. */
export default function FavoritesPreview() {
  const { t } = useT();
  const { slugs, loading } = useFavorites();
  const { getById } = useDestinations();

  const places = [...slugs].reverse().map((slug) => getById(slug)).filter(Boolean);

  if (loading) return null;

  return (
    <Card
      title={t("Favourite places")}
      headingLevel="h2"
      actions={
        places.length > 0 ? (
          <Button to={DASHBOARD_PATHS.favorites} variant="ghost" size="sm" rightIcon={<FiArrowRight />}>
            All {places.length}
          </Button>
        ) : null
      }
    >
      {places.length === 0 ? (
        <p className="favorites-preview__empty">
          <FiHeart aria-hidden="true" /> Tap the heart on a place to keep it here.{" "}
          <Link to="/destinations">{t("Explore Nepal")}</Link>
        </p>
      ) : (
        <ul className="favorites-preview">
          {places.slice(0, SHOWN).map((place) => (
            <li key={place.id}>
              <Link to={`/destinations/${place.id}`} className="favorites-preview__item" aria-label={place.name}>
                <span className="favorites-preview__media">
                  <SafeImage src={place.image} alt="" fallbackLabel={place.name} />
                </span>
                <span className="favorites-preview__name">{place.name}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
