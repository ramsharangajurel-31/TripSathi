import { Link } from "react-router-dom";
import { FiArrowRight } from "react-icons/fi";

import useServerQuery from "../../hooks/useServerQuery";
import { fetchDestinationFacets } from "../../services/catalogApi";
import useT from "../../hooks/useT";

/**
 * "Explore by province": one card for each of Nepal's seven provinces, with
 * the number of destinations and districts we have. Left out if the counts
 * cannot be loaded.
 */
export default function ProvinceExplorer() {
  const { t } = useT();
  const { data, error } = useServerQuery("destination-facets", fetchDestinationFacets);

  if (error || !data) return null;

  return (
    <section id="provinces" className="section" aria-labelledby="provinces-title">
      <div className="container">
        <div className="section-header">
          <span className="section-header__eyebrow">{t("All seven provinces")}</span>
          <h2 id="provinces-title" className="section-header__title">{t("Explore Nepal province by province")}</h2>
          <p className="section-header__subtitle">{t("From the Terai plains to the high Himalaya. Choose a province to see its places, then plan from there.")}</p>
        </div>

        <ul className="province-grid">
          {data.provinces.map((province) => (
            <li key={province.name}>
              <Link
                to={`/destinations?province=${encodeURIComponent(province.name)}`}
                className="province-card"
                aria-label={`${province.name}: ${province.count} destinations`}
              >
                <span className="province-card__name">{province.name.replace(" Province", "")}</span>
                <span className="province-card__meta">
                  {province.count} {province.count === 1 ? "destination" : "destinations"}
                  {province.districts.length > 0 && ` · ${province.districts.length} districts`}
                </span>
                <FiArrowRight className="province-card__icon" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>

        <div className="section-footer">
          <Link to="/destinations" className="link-arrow">{t("Browse all destinations")}<FiArrowRight aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
