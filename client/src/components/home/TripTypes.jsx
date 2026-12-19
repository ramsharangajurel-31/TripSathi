import { Link } from "react-router-dom";
import { FiBookOpen, FiDroplet, FiEye, FiFeather, FiHome, FiStar, FiTriangle, FiZap } from "react-icons/fi";

import useServerQuery from "../../hooks/useServerQuery";
import { fetchDestinationFacets } from "../../services/catalogApi";
import useT from "../../hooks/useT";

// What each kind of trip is, in plain words. The names are the catalog's own categories.
const TYPES = {
  "Mountain & trekking": { icon: FiTriangle, text: "Himalayan trails, base camps and high passes" },
  "Lake & water": { icon: FiDroplet, text: "Lakes, rivers and waterfalls" },
  "National park & wildlife": { icon: FiFeather, text: "Jungle, wildlife and birdlife" },
  "Religious & pilgrimage": { icon: FiStar, text: "Temples and sacred places" },
  "Heritage & culture": { icon: FiBookOpen, text: "Old towns, palaces and museums" },
  Adventure: { icon: FiZap, text: "Active trips for thrill seekers" },
  "Village & local life": { icon: FiHome, text: "Homestays and everyday rural life" },
  "Viewpoint & nature": { icon: FiEye, text: "Hilltops, sunrise and quiet nature" },
};

/**
 * "Browse by trip type": a tile for each destination category that has places,
 * linking to Explore Nepal filtered by it. The counts come from the server.
 * Left out if they cannot be loaded.
 */
export default function TripTypes() {
  const { t } = useT();
  const { data, error } = useServerQuery("destination-facets", fetchDestinationFacets);

  if (error || !data) return null;

  const categories = data.categories.filter((category) => category.count > 0 && TYPES[category.name]);
  if (categories.length === 0) return null;

  return (
    <section className="section section--muted" aria-labelledby="trip-types-title">
      <div className="container">
        <div className="section-header">
          <span className="section-header__eyebrow">{t("Trip ideas")}</span>
          <h2 id="trip-types-title" className="section-header__title">{t("What kind of trip do you want?")}</h2>
          <p className="section-header__subtitle">{t("Start from the kind of experience, then pick a place.")}</p>
        </div>

        <ul className="trip-type-grid">
          {categories.map((category) => {
            const { icon: Icon, text } = TYPES[category.name];
            return (
              <li key={category.name}>
                <Link
                  to={`/destinations?category=${encodeURIComponent(category.name)}`}
                  className="trip-type"
                  aria-label={`${category.name}: ${category.count} destinations`}
                >
                  <span className="trip-type__icon">
                    <Icon aria-hidden="true" />
                  </span>
                  <span className="trip-type__name">{category.name}</span>
                  <span className="trip-type__text">{text}</span>
                  <span className="trip-type__count">
                    {category.count} {category.count === 1 ? "place" : "places"}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
