import { useState } from "react";
import { Link } from "react-router-dom";
import { FiArrowRight, FiCalendar, FiUsers } from "react-icons/fi";

import SafeImage from "./SafeImage";
import useDestinations from "../../hooks/useDestinations";
import { TEMPLATE_KINDS, TRIP_TEMPLATES } from "../../data/tripTemplates";
import { formatCurrency } from "../../utils/formatCurrency";
import classNames from "../../utils/classNames";
import useT from "../../hooks/useT";

/**
 * Ready-made trip ideas. A card opens the planner (`target`, with ?template=)
 * with the answers already filled in. Ideas whose places are not in the
 * catalog are left out, and nothing shows until the catalog has loaded.
 *
 * Props
 *  target   the planner's address: "/plan" or the dashboard's create-trip page
 *  compact  a small strip above the form instead of a full home-page section
 */
export default function TripTemplates({ target, compact = false }) {
  const { t } = useT();
  const { destinations, getById } = useDestinations();
  const [kind, setKind] = useState("all");

  const available = destinations.length === 0 ? [] : TRIP_TEMPLATES.filter((idea) => idea.destinationIds.every((id) => getById(id)));
  if (available.length === 0) return null;

  // The full section can be filtered; the compact strip shows a few.
  const kinds = TEMPLATE_KINDS.filter((item) => available.some((idea) => idea.kind === item.id));
  const ideas = compact ? available.slice(0, 8) : kind === "all" ? available : available.filter((idea) => idea.kind === kind);

  const list = (
    <ul className="templates__list">
      {ideas.map((idea) => {
        const first = getById(idea.destinationIds[0]);
        return (
          <li key={idea.id}>
            <Link to={`${target}?template=${idea.id}`} className="template-card" aria-label={t("Start from {name}", { name: t(idea.title) })}>
              <span className="template-card__media">
                <SafeImage src={first?.image} alt="" fallbackLabel={first?.name} />
              </span>
              <span className="template-card__body">
                <strong className="template-card__title">{t(idea.title)}</strong>
                <span className="template-card__text">{idea.tagline}</span>
                <span className="template-card__meta">
                  <span>
                    <FiCalendar aria-hidden="true" /> {idea.days} days
                  </span>
                  <span>
                    <FiUsers aria-hidden="true" /> {idea.adults + (idea.children || 0)} people
                  </span>
                  <span>from {formatCurrency(idea.budgetTotal)}</span>
                </span>
                <span className="template-card__go">{t("Use this idea")}<FiArrowRight aria-hidden="true" />
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );

  if (compact) {
    return (
      <section className={classNames("templates", "templates--compact")} aria-labelledby="templates-title">
        <h2 id="templates-title" className="templates__title">{t("Not sure where to start? Pick a ready-made idea")}</h2>
        {list}
      </section>
    );
  }

  return (
    <section className="section" aria-labelledby="templates-title">
      <div className="container">
        <div className="section-header">
          <span className="section-header__eyebrow">{t("Ready-made trips")}</span>
          <h2 id="templates-title" className="section-header__title">{t("Start from a trip idea")}</h2>
          <p className="section-header__subtitle">{t("Pick one and the planner opens with the places, days and budget filled in. Change anything you like.")}</p>
        </div>
        <div className="templates__filters" role="group" aria-label={t("Kind of trip")}>
          {[{ id: "all", label: "All" }, ...kinds].map((item) => (
            <button
              key={item.id}
              type="button"
              className={classNames("chip", kind === item.id && "chip--active")}
              aria-pressed={kind === item.id}
              onClick={() => setKind(item.id)}
            >
              {t(item.label)}
            </button>
          ))}
        </div>
        {list}
      </div>
    </section>
  );
}
