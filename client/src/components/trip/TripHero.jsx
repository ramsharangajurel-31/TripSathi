import { FiCalendar, FiMapPin, FiUsers } from "react-icons/fi";

import SafeImage from "../common/SafeImage";
import useDestinations from "../../hooks/useDestinations";
import { formatCurrency } from "../../utils/formatCurrency";
import { formatDateRange } from "../../utils/formatDate";
import { getDurationDays, getHeadcount, getTripCosts } from "../../utils/tripUtils";
import useT from "../../hooks/useT";

/**
 * A photo banner at the top of a trip: the first destination's picture with
 * the places, dates, group and estimated cost over it. The page's own heading
 * (the trip title) stays the <h1>, so this adds no heading. Hidden when printing.
 */
export default function TripHero({ trip }) {
  const { t } = useT();
  const { getById } = useDestinations();
  const places = (trip.destinationIds || []).map((id) => getById(id)).filter(Boolean);
  const first = places[0];
  const days = getDurationDays(trip.departureDate, trip.returnDate);
  const people = getHeadcount(trip);
  const cost = trip.costs?.total ?? getTripCosts(trip).total;

  return (
    <section className="trip-hero no-print" aria-label={t("Trip overview")}>
      <SafeImage src={first?.image} alt="" fallbackLabel={first?.name} priority className="trip-hero__media" />
      <div className="trip-hero__shade" aria-hidden="true" />
      <div className="trip-hero__body">
        <p className="trip-hero__places">
          <FiMapPin aria-hidden="true" /> {places.length > 0 ? places.map((place) => place.name).join(" · ") : "Your trip"}
        </p>
        <p className="trip-hero__big">
          {days} {days === 1 ? "day" : "days"} · {formatCurrency(cost)}
        </p>
        <ul className="trip-hero__chips">
          <li>
            <FiCalendar aria-hidden="true" /> {formatDateRange(trip.departureDate, trip.returnDate)}
          </li>
          <li>
            <FiUsers aria-hidden="true" /> {people} {people === 1 ? "traveller" : "travellers"}
          </li>
          <li>{t("Estimated total")}</li>
        </ul>
      </div>
    </section>
  );
}
