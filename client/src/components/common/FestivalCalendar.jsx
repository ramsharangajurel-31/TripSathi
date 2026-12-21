import { useState } from "react";
import { Link } from "react-router-dom";
import { FiCalendar, FiInfo, FiMapPin } from "react-icons/fi";

import Badge from "../ui/Badge";
import Card from "../ui/Card";
import SkeletonLoader from "./SkeletonLoader";
import useDestinations from "../../hooks/useDestinations";
import useServerQuery from "../../hooks/useServerQuery";
import { FESTIVALS } from "../../data/festivals";
import { fetchFestivals } from "../../services/festivalsApi";
import { festivalsForMonth, toCalendarFallback } from "../../utils/festivalCalendar";
import { formatDate, formatDateRange } from "../../utils/formatDate";
import { MONTH_NAMES, currentMonthInNepal, currentYearInNepal } from "../../utils/season";
import classNames from "../../utils/classNames";
import useT from "../../hooks/useT";

const MONTHS_AHEAD = 12;

// Built once: used when the server's list cannot be loaded, so the calendar still works.
const FALLBACK = FESTIVALS.map(toCalendarFallback);

const STATUS_BADGE = {
  official: { variant: "success", label: "Official date" },
  calculated: { variant: "info", label: "Calculated date" },
  approximate: { variant: "warning", label: "Approximate dates" },
};

function DatedOccurrence({ item, t }) {
  const badge = STATUS_BADGE[item.status] ?? STATUS_BADGE.approximate;
  return (
    <li className="festival__date">
      <div className="festival__date-main">
        <span className="festival__date-day">
          <FiCalendar aria-hidden="true" /> {formatDateRange(item.startDate, item.endDate || item.startDate)}
        </span>
        {item.label && <span className="festival__date-label">{item.label}</span>}
        {item.scope && <span className="festival__date-scope">{item.scope}</span>}
      </div>
      <div className="festival__date-meta">
        <Badge variant={badge.variant}>{t(badge.label)}</Badge>
        {item.sourceName && (
          <span className="festival__source">
            {item.sourceUrl ? (
              <a href={item.sourceUrl} target="_blank" rel="noopener noreferrer">
                {t("Source: {source}", { source: item.sourceName })}
              </a>
            ) : (
              t("Source: {source}", { source: item.sourceName })
            )}
            {item.checkedOn && ` · ${t("Checked on {date}", { date: formatDate(item.checkedOn) })}`}
          </span>
        )}
        {item.reviewState !== "approved" && <span className="festival__pending">{t("Date not confirmed yet")}</span>}
      </div>
    </li>
  );
}

/**
 * Festivals by month, starting with the current month in Nepal. Each one has a
 * "Plan around this" link that opens the planner on a place where it can be seen.
 *
 * The server keeps each festival's usual months and, where a published source
 * gives them, exact dated occurrences with the source and the day it was
 * checked (see utils/festivalCalendar.js for which festival shows in which
 * month). A festival with no dated occurrence for the year is marked
 * "Approximate dates". A dot on a month button means festivals are listed for it.
 *
 * Props
 *  planPath   page that starts a trip: "/plan" (public) or the dashboard's create-trip page
 *  compact    show fewer festivals (for the dashboard)
 */
export default function FestivalCalendar({ planPath = "/plan", compact = false }) {
  const { t } = useT();
  const { destinations, getById } = useDestinations();
  const thisMonth = currentMonthInNepal();
  const thisYear = currentYearInNepal();
  const [month, setMonth] = useState(thisMonth);

  // The server's list has the dated occurrences. If it cannot be reached, the built-in list
  // (usual months only, all approximate) keeps the calendar working.
  const festivalsQuery = useServerQuery("festivals", fetchFestivals);
  const festivals = festivalsQuery.data ?? FALLBACK;

  // Only link to places the catalog really has.
  const known = (slug) => destinations.length === 0 || Boolean(getById(slug));

  // Twelve months from now, each with its year (January after December is next year).
  const months = Array.from({ length: MONTHS_AHEAD }, (_, offset) => {
    const value = (thisMonth + offset) % 12;
    const year = thisYear + (thisMonth + offset >= 12 ? 1 : 0);
    const count = festivalsForMonth(festivals, year, value).length;
    return { value, year, count };
  });
  const selected = months.find((item) => item.value === month) ?? months[0];
  const list = festivalsForMonth(festivals, selected.year, month).slice(0, compact ? 3 : undefined);

  if (festivalsQuery.loading && !festivalsQuery.data) {
    return (
      <Card title={t("Festival calendar")} headingLevel="h2">
        <SkeletonLoader variant="list" rows={3} />
      </Card>
    );
  }

  return (
    <Card title={t("Festival calendar")} headingLevel="h2">
      <div className="festival__months" role="group" aria-label={t("Choose a month")}>
        {months.map(({ value, year, count }) => (
          <button
            key={value}
            type="button"
            className={classNames("festival__month", value === month && "is-active", count > 0 && "has-festivals")}
            aria-pressed={value === month}
            aria-label={t("{month} {year}, festivals listed: {count}", { month: MONTH_NAMES[value], year, count })}
            onClick={() => setMonth(value)}
          >
            <span>{MONTH_NAMES[value].slice(0, 3)}</span>
            <small className="festival__month-year">{year}</small>
          </button>
        ))}
      </div>

      <p className="festival__legend">
        <span className="festival__dot" aria-hidden="true" />
        {t("A dot marks a month with festivals.")}
      </p>

      {list.length === 0 ? (
        <p className="festival__empty">
          {t("No big festival is listed for {month} {year}. It is a quiet month, which is good for fewer crowds.", {
            month: MONTH_NAMES[month],
            year: selected.year,
          })}
        </p>
      ) : (
        <ul className="festival__list">
          {list.map(({ festival, occurrences }) => {
            const slug = festival.places.find(known) ?? null;
            const dated = occurrences.length > 0;
            return (
              <li key={festival.id} className="festival__item">
                <div className="festival__head">
                  <strong className="festival__name">{festival.name}</strong>
                  {!dated && (
                    <span className="festival__when">
                      <FiCalendar aria-hidden="true" /> {festival.when}
                    </span>
                  )}
                </div>
                <div className="festival__body">
                  <p className="festival__blurb">{festival.blurb}</p>
                  {festival.tip && <p className="festival__tip">{festival.tip}</p>}
                  {dated && (
                    <ul className="festival__dates">
                      {occurrences.map((item) => (
                        <DatedOccurrence key={`${item.year}-${item.label}-${item.startDate}`} item={item} t={t} />
                      ))}
                    </ul>
                  )}
                </div>
                <div className="festival__side">
                  {!dated && <Badge variant="warning" icon={<FiInfo />}>{t("Approximate dates")}</Badge>}
                  {slug && (
                    <Link to={`${planPath}?destination=${slug}`} className="festival__plan">
                      <FiMapPin aria-hidden="true" />{t("Plan around this")}</Link>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <p className="festival__note">
        <FiInfo aria-hidden="true" />
        <span>{t("Most festival dates follow the lunar calendar and change every year. Check the exact days before you book.")}</span>
      </p>
    </Card>
  );
}
