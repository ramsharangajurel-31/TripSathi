import { FiArrowRight, FiCalendar, FiMapPin, FiPlus, FiUsers } from "react-icons/fi";

import Button from "../ui/Button";
import { DASHBOARD_PATHS, tripPath } from "../../data/dashboardData";
import { formatCurrency } from "../../utils/formatCurrency";
import { diffInDays, formatDateRange, todayISO } from "../../utils/formatDate";
import { pickNextTrip } from "../../utils/dashboardStats";
import { getDurationDays, getHeadcount, getTripCosts, getTripDestinationNames } from "../../utils/tripUtils";
import useT from "../../hooks/useT";

function countdownText({ state, days }, duration) {
  if (state === "ongoing") return { big: `Day ${Math.min(days, duration)}`, small: `of ${duration}, happening now` };
  if (days === 0) return { big: "Today", small: "your trip starts" };
  if (days === 1) return { big: "1 day", small: "to go" };
  return { big: `${days} days`, small: "to go" };
}

/**
 * The most important thing on the dashboard: the trip in progress or the next
 * one to leave, with a countdown. With no trip, an invitation to plan one.
 */
export default function NextTripCard({ trips }) {
  const { t } = useT();
  const next = pickNextTrip(trips, todayISO(), diffInDays);

  if (!next) {
    return (
      <section className="next-trip next-trip--empty" aria-label={t("Your next trip")}>
        <div>
          <p className="next-trip__eyebrow">{t("Your next trip")}</p>
          <h2 className="next-trip__title">{t("Where to next?")}</h2>
          <p className="next-trip__meta">{t("Plan a trip and see its itinerary, route and cost here.")}</p>
        </div>
        <Button to={DASHBOARD_PATHS.createTrip} variant="accent" size="lg" leftIcon={<FiPlus />}>{t("Plan a trip")}</Button>
      </section>
    );
  }

  const { trip } = next;
  const duration = getDurationDays(trip.departureDate, trip.returnDate);
  const costs = getTripCosts(trip);
  const countdown = countdownText(next, duration);

  return (
    <section className="next-trip" aria-label={t("Your next trip")}>
      <div className="next-trip__main">
        <p className="next-trip__eyebrow">{next.state === "ongoing" ? "Happening now" : "Your next trip"}</p>
        <h2 className="next-trip__title">{trip.title}</h2>
        <ul className="next-trip__meta">
          <li>
            <FiMapPin aria-hidden="true" /> {getTripDestinationNames(trip)}
          </li>
          <li>
            <FiCalendar aria-hidden="true" /> {formatDateRange(trip.departureDate, trip.returnDate)} · {duration} {duration === 1 ? "day" : "days"}
          </li>
          <li>
            <FiUsers aria-hidden="true" /> {getHeadcount(trip)} {getHeadcount(trip) === 1 ? "traveller" : "travellers"} · estimated {formatCurrency(costs.total)}
          </li>
        </ul>
        <Button to={tripPath(trip.id)} variant="light" rightIcon={<FiArrowRight />}>{t("Open trip")}</Button>
      </div>

      <div className="next-trip__count" aria-label={`${countdown.big} ${countdown.small}`}>
        <strong>{countdown.big}</strong>
        <span>{countdown.small}</span>
      </div>
    </section>
  );
}
