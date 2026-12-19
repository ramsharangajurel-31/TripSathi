import { Link } from "react-router-dom";
import { FiArrowRight, FiCalendar, FiCompass, FiCreditCard, FiHeart, FiShield, FiTruck } from "react-icons/fi";

import { GUIDE_SECTIONS } from "../../data/travelGuide";
import useT from "../../hooks/useT";

const ICONS = {
  permits: FiShield,
  altitude: FiHeart,
  seasons: FiCalendar,
  transport: FiTruck,
  money: FiCreditCard,
  respect: FiCompass,
};

/**
 * "Travel essentials": a tile for each part of the travel guide. Each one opens
 * the guide at that section.
 */
export default function TravelEssentials() {
  const { t } = useT();
  return (
    <section className="section" aria-labelledby="essentials-title">
      <div className="container">
        <div className="section-header">
          <span className="section-header__eyebrow">{t("Before you go")}</span>
          <h2 id="essentials-title" className="section-header__title">{t("Travel essentials for Nepal")}</h2>
          <p className="section-header__subtitle">{t("Permits, altitude, seasons and getting around, in plain words.")}</p>
        </div>

        <ul className="trip-type-grid essentials-grid">
          {GUIDE_SECTIONS.map((section) => {
            const Icon = ICONS[section.id] ?? FiCompass;
            return (
              <li key={section.id}>
                <Link to={`/travel-guide#${section.id}`} className="trip-type">
                  <span className="trip-type__icon">
                    <Icon aria-hidden="true" />
                  </span>
                  <span className="trip-type__name">{section.title}</span>
                  <span className="trip-type__text">{section.summary}</span>
                  <span className="trip-type__count">{t("Read more")}<FiArrowRight aria-hidden="true" />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>

        <div className="section-footer">
          <Link to="/travel-guide#packing" className="link-arrow">{t("Packing checklist")}<FiArrowRight aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
