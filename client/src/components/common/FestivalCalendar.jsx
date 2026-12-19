import { useState } from "react";
import { Link } from "react-router-dom";
import { FiCalendar, FiMapPin } from "react-icons/fi";

import Card from "../ui/Card";
import useDestinations from "../../hooks/useDestinations";
import { FESTIVALS } from "../../data/festivals";
import { MONTH_NAMES, currentMonthInNepal } from "../../utils/season";
import classNames from "../../utils/classNames";
import useT from "../../hooks/useT";

const MONTHS_AHEAD = 12;

/**
 * Festivals by month, starting with the current month in Nepal. Each one has a
 * "Plan around this" link that opens the planner on a place where it can be seen.
 * Only the usual months are shown, since lunar dates change every year.
 *
 * Props
 *  planPath   page that starts a trip: "/plan" (public) or the dashboard's create-trip page
 *  compact    show fewer festivals (for the dashboard)
 */
export default function FestivalCalendar({ planPath = "/plan", compact = false }) {
  const { t } = useT();
  const { destinations, getById } = useDestinations();
  const thisMonth = currentMonthInNepal();
  const [month, setMonth] = useState(thisMonth);

  // Only link to places the catalog really has.
  const known = (slug) => destinations.length === 0 || Boolean(getById(slug));

  const months = Array.from({ length: MONTHS_AHEAD }, (_, offset) => (thisMonth + offset) % 12);
  const list = FESTIVALS.filter((festival) => festival.months.includes(month)).slice(0, compact ? 3 : undefined);

  return (
    <Card title={t("Festival calendar")} headingLevel="h2">
      <div className="festival__months" role="group" aria-label={t("Choose a month")}>
        {months.map((value) => (
          <button
            key={value}
            type="button"
            className={classNames("festival__month", value === month && "is-active")}
            aria-pressed={value === month}
            onClick={() => setMonth(value)}
          >
            {MONTH_NAMES[value].slice(0, 3)}
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <p className="festival__empty">No big festival is listed for {MONTH_NAMES[month]}. It is a quiet month, which is good for fewer crowds.</p>
      ) : (
        <ul className="festival__list">
          {list.map((festival) => {
            const slug = festival.places.find(known) ?? null;
            return (
              <li key={festival.id} className="festival__item">
                <strong className="festival__name">{festival.name}</strong>
                <span className="festival__when">
                  <FiCalendar aria-hidden="true" /> {festival.when}
                </span>
                <p className="festival__blurb">{festival.blurb}</p>
                {festival.tip && <p className="festival__tip">{festival.tip}</p>}
                {slug && (
                  <Link to={`${planPath}?destination=${slug}`} className="festival__plan">
                    <FiMapPin aria-hidden="true" />{t("Plan around this")}</Link>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <p className="festival__note">{t("Most festival dates follow the lunar calendar and change every year. Check the exact days before you book.")}</p>
    </Card>
  );
}
