import { useEffect, useRef } from "react";
import { FiArrowRight, FiClock, FiMapPin, FiX } from "react-icons/fi";

import ErrorState from "../common/ErrorState";
import SafeImage from "../common/SafeImage";
import SkeletonLoader from "../common/SkeletonLoader";
import Badge from "../ui/Badge";
import Button from "../ui/Button";
import Card from "../ui/Card";
import { INTERESTS } from "../../data/destinations";
import useDestinations from "../../hooks/useDestinations";
import { BUDGET_LEVELS, matchDestinations } from "../../utils/budgetMatch";
import { formatCurrency } from "../../utils/formatCurrency";

const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;

/** The text the trip wizard shows in its description box when a visitor continues from here. */
function tripText(destination, query) {
  const interest = INTERESTS.find((item) => item.id === query.interest)?.label.toLowerCase();
  const text = `${plural(query.days, "day")} in ${destination.name} for ${plural(query.travelers, "person").replace(
    "persons",
    "people"
  )}, total budget ${formatCurrency(query.budget)}${interest ? `, interested in ${interest}` : ""}.`;
  return text.slice(0, 500);
}

/**
 * Results of the quick planner, shown under the hero.
 *
 * Props
 *  query    { days, travelers, budget, level, interest } with whole numbers
 *  onClose  function(): hide the results
 *
 * It scrolls into view and takes focus when the search changes, so keyboard
 * and screen reader users land on the answer.
 */
export default function BudgetMatches({ query, onClose }) {
  const { destinations, loading, error, reload } = useDestinations();
  const headingRef = useRef(null);

  useEffect(() => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    headingRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    headingRef.current?.focus({ preventScroll: true });
  }, [query]);

  const result = matchDestinations(destinations, query);
  const levelLabel = BUDGET_LEVELS.find((item) => item.value === query.level)?.label.toLowerCase();

  return (
    <section className="section budget-matches" aria-labelledby="budget-matches-title">
      <div className="container">
        <div className="budget-matches__head">
          <div>
            <h2 id="budget-matches-title" ref={headingRef} tabIndex={-1} className="section-header__title">
              {loading
                ? "Finding places for your budget..."
                : result.total > 0
                  ? `${plural(result.total, "place")} fit ${formatCurrency(query.budget)}`
                  : "Nothing fits that budget yet"}
            </h2>
            <p className="section-header__subtitle">
              {plural(query.days, "day")} · {plural(query.travelers, "traveller")} · {levelLabel} level
              {result.total > 6 ? ` · showing the best 6 of ${result.total}` : ""}
            </p>
          </div>
          <Button variant="ghost" size="sm" leftIcon={<FiX />} onClick={onClose}>
            Hide results
          </Button>
        </div>

        {error && destinations.length === 0 && (
          <ErrorState title="Could not load destinations" message={error.message} onRetry={reload} />
        )}

        {loading && destinations.length === 0 && <SkeletonLoader variant="card" count={3} />}

        {!loading && result.total === 0 && destinations.length > 0 && (
          <p className="budget-matches__none">
            {result.cheapest
              ? `The least costly place, ${result.cheapest.destination.name}, is about ${formatCurrency(
                  result.cheapest.cost
                )} at this level. Try a higher budget, fewer days or travellers, or the budget level.`
              : "No destination has cost estimates yet."}
          </p>
        )}

        {result.matches.length > 0 && (
          <ul className="destination-grid">
            {result.matches.map(({ destination, cost, headroom, tight, interestMatch }) => (
              <li key={destination.id}>
                <Card
                  hover
                  padded={false}
                  className="destination-card"
                  media={<SafeImage src={destination.image} alt={`${destination.name}, Nepal`} fallbackLabel={destination.name} />}
                >
                  <div className="destination-card__body">
                    <div className="budget-matches__badges">
                      {interestMatch && <Badge variant="success">Matches your interest</Badge>}
                      <Badge variant={tight ? "warning" : "primary"}>{tight ? "Fits, but tight" : "Fits comfortably"}</Badge>
                    </div>
                    <h3 className="destination-card__name">{destination.name}</h3>
                    <p className="destination-card__province">
                      <FiMapPin size={14} aria-hidden="true" />
                      {[destination.district, destination.province].filter(Boolean).join(", ")}
                    </p>
                    <p className="destination-card__tagline">{destination.tagline}</p>

                    <p className="match-card__total">
                      About {formatCurrency(cost)}
                      <small> for stay, food and local transport</small>
                    </p>
                    <p className="match-card__left">
                      {formatCurrency(headroom)} left for getting there and activities
                    </p>
                    <p className="destination-card__days">
                      <FiClock size={14} aria-hidden="true" />
                      Best with {plural(destination.recommendedDays, "day")}
                    </p>

                    <div className="match-card__actions">
                      <Button
                        to={`/plan?${new URLSearchParams({
                          destination: destination.id,
                          q: tripText(destination, query),
                        })}`}
                        variant="primary"
                        size="sm"
                        rightIcon={<FiArrowRight />}
                      >
                        Plan this trip
                      </Button>
                      <Button to={`/destinations/${destination.id}`} variant="ghost" size="sm">
                        Details
                      </Button>
                    </div>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        )}

        <p className="estimate-note">
          These are estimates, not quotes. Plan the trip to see the full itinerary with the cost of getting there and
          of activities.
        </p>
      </div>
    </section>
  );
}
