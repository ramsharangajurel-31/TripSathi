import { useState } from "react";
import { Link } from "react-router-dom";
import { FiArrowRight, FiCalendar, FiClock, FiMapPin } from "react-icons/fi";

import ErrorState from "../common/ErrorState";
import SafeImage from "../common/SafeImage";
import SkeletonLoader from "../common/SkeletonLoader";
import WeatherNow from "../common/WeatherNow";
import Badge from "../ui/Badge";
import Button from "../ui/Button";
import Card from "../ui/Card";
import Select from "../ui/Select";
import useDestinations from "../../hooks/useDestinations";
import { MONTH_NAMES, currentMonthInNepal, inSeason } from "../../utils/season";
import useT from "../../hooks/useT";

const COPIES = 4; // the first places are repeated at the end so the loop never shows a gap
const SECONDS_PER_PLACE = 6; // the row moves one place every six seconds, without stopping
const EAGER = 12; // the first places load at once, the rest as the row nears them
const MONTH_OPTIONS = MONTH_NAMES.map((name, index) => ({ value: String(index), label: name }));

/**
 * "Best places to go this month": destinations whose best season covers the
 * chosen month (the current month in Nepal to begin with). Four are in view on
 * a wide screen. The row drifts slowly to the left all the time, without
 * stopping, and starts again from the first place after the last. The live
 * weather is shown only for the current month, because it describes today.
 * A place whose season text cannot be read is left out, never guessed.
 */
export default function SeasonalPicks() {
  const { t } = useT();
  const { destinations, loading, error, reload } = useDestinations();
  const thisMonth = currentMonthInNepal();
  const [month, setMonth] = useState(thisMonth);

  const inMonth = destinations
    .filter((destination) => inSeason(destination.bestSeason, month) === true)
    .sort(
      (a, b) =>
        Number(b.popular) - Number(a.popular) ||
        (b.rating ?? 0) - (a.rating ?? 0) ||
        a.name.localeCompare(b.name)
    );
  const count = inMonth.length;
  const loops = count > COPIES;
  // The row: every place, then the first few again for the seamless loop.
  const row = loops ? [...inMonth, ...inMonth.slice(0, COPIES)] : inMonth;
  const isNow = month === thisMonth;

  return (
    <section id="when-to-go" className="section" aria-labelledby="seasonal-title">
      <div className="container">
        <div className="section-header">
          <span className="section-header__eyebrow">{t("When to go")}</span>
          <h2 id="seasonal-title" className="section-header__title">
            {isNow ? `Best places to visit this ${MONTH_NAMES[month]}` : `Best places to visit in ${MONTH_NAMES[month]}`}
          </h2>
          <p className="section-header__subtitle">{t("Based on each place's best season. Pick another month if you are planning ahead.")}</p>
        </div>

        <div className="seasonal__controls">
          <Select
            label={t("I am travelling in")}
            name="month"
            options={MONTH_OPTIONS}
            value={String(month)}
            onChange={(event) => setMonth(Number(event.target.value))}
          />
          {inMonth.length > 0 && (
            <p className="seasonal__count" aria-live="polite">
              {inMonth.length} {inMonth.length === 1 ? "place is" : "places are"} in season
              
            </p>
          )}
        </div>

        {error && destinations.length === 0 && (
          <ErrorState title={t("Could not load destinations")} message={error.message} onRetry={reload} />
        )}
        {loading && destinations.length === 0 && <SkeletonLoader variant="card" count={3} />}

        {!loading && destinations.length > 0 && count === 0 && (
          <p className="budget-matches__none">
            No place lists {MONTH_NAMES[month]} as its best season. Many places can still be visited then. Open a
            destination to read its details.
          </p>
        )}

        {count > 0 && (
          <div className="seasonal__slider">
            <div className="seasonal__viewport">
              <ul
                key={month}
                className={`seasonal__track${loops ? " seasonal__track--moving" : ""}`}
                style={{ "--count": count, "--duration": `${count * SECONDS_PER_PLACE}s` }}
              >
                {row.map((destination, position) => (
                  <li key={`${destination.id}-${position}`} className="seasonal__item">
                    <Card
                      as={Link}
                      to={`/destinations/${destination.id}`}
                      hover
                      padded={false}
                      className="destination-card"
                      aria-label={`${destination.name}, best season ${destination.bestSeason}`}
                      media={
                        <SafeImage
                          src={destination.image}
                          alt={`${destination.name}, Nepal`}
                          fallbackLabel={destination.name}
                          priority={position < EAGER}
                        />
                      }
                    >
                      <div className="destination-card__body">
                        <Badge variant="success">
                          <FiCalendar size={12} aria-hidden="true" /> {destination.bestSeason}
                        </Badge>
                        <h3 className="destination-card__name">{destination.name}</h3>
                        <p className="destination-card__province">
                          <FiMapPin size={14} aria-hidden="true" />
                          {[destination.district, destination.province].filter(Boolean).join(", ")}
                        </p>
                        <p className="destination-card__tagline">{destination.tagline}</p>
                        {isNow && <WeatherNow destinationId={destination.id} className="destination-card__province" />}
                        <p className="destination-card__days">
                          <FiClock size={14} aria-hidden="true" />
                          Best with {destination.recommendedDays} {destination.recommendedDays === 1 ? "day" : "days"}
                        </p>
                      </div>
                    </Card>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        <div className="section-footer">
          <Button to="/destinations" variant="ghost" rightIcon={<FiArrowRight />}>{t("Browse all destinations")}</Button>
        </div>
      </div>
    </section>
  );
}
