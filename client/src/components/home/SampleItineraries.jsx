import { FiArrowRight, FiUsers } from "react-icons/fi";

import ErrorState from "../common/ErrorState";
import SkeletonLoader from "../common/SkeletonLoader";
import Badge from "../ui/Badge";
import Button from "../ui/Button";
import Card from "../ui/Card";
import { INTERESTS } from "../../data/destinations";
import useDestinations from "../../hooks/useDestinations";
import useServerQuery from "../../hooks/useServerQuery";
import { fetchSampleTrips } from "../../services/samplesApi";
import { formatCurrency } from "../../utils/formatCurrency";
import useT from "../../hooks/useT";

const interestLabel = (id) => INTERESTS.find((item) => item.id === id)?.label.toLowerCase() ?? id;

const travellers = (trip) => {
  const total = trip.adults + trip.children;
  return trip.children > 0 ? `${total} travellers, ${trip.children} children` : `${total} ${total === 1 ? "traveller" : "travellers"}`;
};

// The day's own title often repeats its first activity ("Davis Falls and ...
// · Davis Falls and ..."). Only the activities the title does not already name
// are listed under it.
const extraActivities = (day) =>
  day.activities.filter((name) => !day.title.toLowerCase().includes(name.toLowerCase()));

/** The text the trip wizard shows in its description box for "Use this plan". */
function tripText(trip, placeName) {
  const people = trip.adults + trip.children;
  const text = `${trip.durationDays} days in ${placeName} for ${people} ${people === 1 ? "person" : "people"}, total budget ${formatCurrency(
    trip.budget
  )}, interested in ${trip.interests.map(interestLabel).join(", ")}.`;
  return text.slice(0, 500);
}

/**
 * "Ready-made trips": example itineraries planned by the real planner, with
 * their cost. Each one opens the trip wizard already pointed at the same place.
 * Left out if they cannot be loaded or none can be planned.
 */
export default function SampleItineraries() {
  const { t } = useT();
  const { data, error, reload } = useServerQuery("sample-trips", fetchSampleTrips);
  const { getById } = useDestinations();

  if (error) {
    return (
      <section className="section" aria-label={t("Ready-made trips")}>
        <div className="container">
          <ErrorState title={t("Could not load the example trips")} message={error.message} onRetry={reload} />
        </div>
      </section>
    );
  }

  if (data && data.trips.length === 0) return null;

  return (
    <section className="section section--muted" aria-labelledby="samples-title">
      <div className="container">
        <div className="section-header">
          <span className="section-header__eyebrow">{t("Ready-made trips")}</span>
          <h2 id="samples-title" className="section-header__title">{t("See what a plan looks like")}</h2>
          <p className="section-header__subtitle">{t("Real itineraries from the TripSathi planner, with the day-by-day plan and what it costs. Use one as a starting point and change anything.")}</p>
        </div>

        {!data && <SkeletonLoader variant="card" count={3} />}

        {data && (
          <ul className="sample-grid">
            {data.trips.map((trip) => {
              const place = getById(trip.destinationIds[0])?.name ?? trip.title;
              return (
                <li key={trip.id}>
                  <Card className="sample-trip" as="article" aria-labelledby={`sample-${trip.id}`}>
                    <p className="sample-trip__headline">{trip.headline}</p>
                    <h3 id={`sample-${trip.id}`} className="sample-trip__title">
                      {trip.title}
                    </h3>
                    <p className="sample-trip__meta">
                      <FiUsers aria-hidden="true" /> {travellers(trip)} · {trip.durationDays} days
                    </p>

                    <p className="sample-trip__cost">
                      {formatCurrency(trip.total)}
                      <small>
                        {trip.withinBudget
                          ? `of ${formatCurrency(trip.budget)} · ${formatCurrency(trip.remaining)} to spare`
                          : `over the ${formatCurrency(trip.budget)} budget`}
                      </small>
                    </p>
                    <Badge variant={trip.withinBudget ? "success" : "warning"}>
                      {trip.withinBudget ? "Within budget" : "Over budget"}
                    </Badge>

                    <ol className="sample-trip__days" aria-label={t("Day by day")}>
                      {trip.days.map((day) => {
                        const extra = extraActivities(day);
                        return (
                          <li key={day.day}>
                            <span className="sample-trip__day">Day {day.day}</span>
                            <span className="sample-trip__what">
                              <span className="sample-trip__what-title">{t(day.title)}</span>
                              {extra.length > 0 && (
                                <span className="sample-trip__what-extra">Also: {extra.join(", ")}</span>
                              )}
                            </span>
                          </li>
                        );
                      })}
                    </ol>

                    <Button
                      to={`/plan?${new URLSearchParams({
                        destination: trip.destinationIds[0],
                        q: tripText(trip, place),
                      })}`}
                      variant="primary"
                      block
                      rightIcon={<FiArrowRight />}
                    >{t("Use this plan")}</Button>
                  </Card>
                </li>
              );
            })}
          </ul>
        )}

        {data && <p className="estimate-note">{data.disclaimer}</p>}
      </div>
    </section>
  );
}
