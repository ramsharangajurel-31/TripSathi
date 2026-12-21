import { Suspense, lazy } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { FiArrowLeft, FiCalendar, FiClock, FiMapPin, FiNavigation, FiTrendingUp } from "react-icons/fi";

import EmptyState from "../components/common/EmptyState";
import ErrorState from "../components/common/ErrorState";
import SafeImage from "../components/common/SafeImage";
import SkeletonLoader from "../components/common/SkeletonLoader";
import WeatherNow from "../components/common/WeatherNow";
import DataQualityBadge from "../components/explore/DataQualityBadge";
import Badge from "../components/ui/Badge";
import FavoriteButton from "../components/common/FavoriteButton";
import Button from "../components/ui/Button";
import Card from "../components/ui/Card";
import LocalExperiences from "../components/explore/LocalExperiences";
import { BUDGET_TIERS, INTERESTS, getDailyCost } from "../data/destinations";
import useSeo from "../hooks/useSeo";
import useServerQuery from "../hooks/useServerQuery";
import {
  fetchAttractionsOf,
  fetchDestinationDetails,
  fetchNearbyDestinations,
} from "../services/catalogApi";
import { formatCurrency } from "../utils/formatCurrency";
import { formatDate, todayISO } from "../utils/formatDate";
import useT from "../hooks/useT";

const sourceTypeLabel = (t, type) =>
  ({
    official: t("Official source"),
    "provider-confirmed": t("Confirmed by the provider"),
    "market-estimate": t("Market estimate"),
    dynamic: t("Changes often"),
  })[type] ?? type;

const confidenceLabel = (t, level) => ({ low: t("Low"), medium: t("Medium"), high: t("High") })[level] ?? level;

// The map library is large: it loads only when a destination page needs it.
const PlaceMap = lazy(() => import("../components/explore/PlaceMap"));

const INTEREST_LABELS = Object.fromEntries(INTERESTS.map((item) => [item.id, item.label]));
const TIER_LABELS = { budget: "Budget", standard: "Standard", premium: "Premium" };

const describeFee = (fee) => (fee === null ? "Entry fee unknown" : fee === 0 ? "Free entry" : `${formatCurrency(fee)} entry`);

function Fact({ icon, label, children }) {
  return (
    <div className="detail-fact">
      <span className="detail-fact__icon" aria-hidden="true">
        {icon}
      </span>
      <div>
        <dt className="detail-fact__label">{label}</dt>
        <dd className="detail-fact__value">{children}</dd>
      </div>
    </div>
  );
}

function Attractions({ slug }) {
  const { t } = useT();
  const { data, error, reload } = useServerQuery(`attractions-${slug}`, (signal) => fetchAttractionsOf(slug, signal));

  if (error) return <ErrorState title={t("Could not load attractions")} message={error.message} onRetry={reload} />;
  if (!data) return <SkeletonLoader variant="list" count={3} />;
  if (data.length === 0) {
    return <p className="detail-muted">{t("No attractions have been added for this place yet.")}</p>;
  }

  return (
    <>
      <ul className="detail-attractions">
        {data.map((attraction) => (
          <li key={attraction.id} className="detail-attraction">
            <div className="detail-attraction__head">
              <h3 className="detail-attraction__name">{attraction.name}</h3>
              <Badge variant="neutral">{attraction.type}</Badge>
            </div>
            {attraction.description && <p className="detail-attraction__text">{attraction.description}</p>}
            <p className="detail-attraction__fee">{describeFee(attraction.entryFee)}</p>
          </li>
        ))}
      </ul>
      <p className="estimate-note">{t("Entry fees are left unknown until they are checked. Ask locally before you go.")}</p>
    </>
  );
}

function MapAndNearby({ destination }) {
  const { t } = useT();
  const navigate = useNavigate();
  const nearby = useServerQuery(`nearby-${destination.id}`, (signal) =>
    fetchNearbyDestinations(destination.id, { limit: 6, maxKm: 150 }, signal)
  );

  const center = destination.point && { name: destination.name, ...destination.point };

  return (
    <>
      <section className="detail-section" aria-labelledby="map-heading">
        <h2 id="map-heading" className="detail-section__title">{t("On the map")}</h2>

        {center ? (
          <Suspense fallback={<div className="trip-map trip-map--place trip-map--loading" role="status">{t("Loading map...")}</div>}>
            <PlaceMap
              center={center}
              others={nearby.data ?? []}
              onOpen={(slug) => navigate(`/destinations/${slug}`)}
            />
          </Suspense>
        ) : (
          <p className="detail-muted">{t("The location of this place has not been added yet.")}</p>
        )}
      </section>

      {nearby.data && nearby.data.length > 0 && (
        <section className="detail-section" aria-labelledby="nearby-heading">
          <h2 id="nearby-heading" className="detail-section__title">{t("Nearby destinations")}</h2>
          <ul className="nearby-list">
            {nearby.data.map((place) => (
              <li key={place.slug}>
                <Link to={`/destinations/${place.slug}`} className="nearby-card">
                  <span className="nearby-card__name">{place.name}</span>
                  <span className="nearby-card__meta">
                    {[place.district, place.category].filter(Boolean).join(" · ") || place.province}
                  </span>
                  <span className="nearby-card__distance">about {Math.round(place.distanceKm)} km away in a straight line</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

/** One destination: facts, estimated costs, attractions, map and nearby places. */
export default function DestinationDetails() {
  const { t } = useT();
  const { slug } = useParams();
  const { data: destination, error, reload } = useServerQuery(`destination-${slug}`, (signal) =>
    fetchDestinationDetails(slug, signal)
  );
  const loaded = destination && destination.id === slug ? destination : null;
  useSeo({
    title: loaded ? `${loaded.name}, ${loaded.province || "Nepal"}` : "Destination",
    description: loaded
      ? `${loaded.tagline}. ${loaded.description || ""} Best season: ${loaded.bestSeason}. Plan it with a day-by-day itinerary and cost estimate.`
      : "",
    image: loaded?.image,
    jsonLd: loaded
      ? {
          "@context": "https://schema.org",
          "@type": "TouristDestination",
          name: loaded.name,
          description: loaded.tagline,
          ...(loaded.image ? { image: loaded.image } : {}),
          address: {
            "@type": "PostalAddress",
            ...(loaded.district ? { addressLocality: loaded.district } : {}),
            ...(loaded.province ? { addressRegion: loaded.province } : {}),
            addressCountry: "NP",
          },
          ...(loaded.point
            ? { geo: { "@type": "GeoCoordinates", latitude: loaded.point.latitude, longitude: loaded.point.longitude } }
            : {}),
        }
      : null,
  });

  if (error?.code === "DESTINATION_NOT_FOUND" || error?.status === 404) {
    return (
      <section className="section">
        <div className="container">
          <EmptyState
            title={t("Destination not found")}
            message={t("It may have been renamed or hidden.")}
            actionLabel="Explore destinations"
            actionTo="/destinations"
          />
        </div>
      </section>
    );
  }

  if (error && !destination) {
    return (
      <section className="section">
        <div className="container">
          <ErrorState title={t("Could not load this destination")} message={error.message} onRetry={reload} />
        </div>
      </section>
    );
  }

  if (!destination || destination.id !== slug) {
    return (
      <section className="section">
        <div className="container">
          <SkeletonLoader variant="card" count={1} />
        </div>
      </section>
    );
  }

  const place = [destination.municipality, destination.district, destination.province].filter(Boolean).join(", ");
  const photo = destination.images[0];
  const access = destination.fromKathmandu;
  const isKathmandu = access.distanceKm === 0;

  return (
    <>
      <section className="detail-hero">
        <div className="detail-hero__media" aria-hidden="true">
          <SafeImage src={destination.image} alt="" priority />
        </div>
        <div className="detail-hero__overlay" aria-hidden="true" />

        <div className="container detail-hero__inner">
          <Link to="/destinations" className="detail-hero__back">
            <FiArrowLeft aria-hidden="true" />{t("All destinations")}</Link>

          <div className="detail-hero__badges">
            {destination.category && <Badge variant="primary">{destination.category}</Badge>}
            <DataQualityBadge status={destination.verificationStatus} source={destination.dataSource?.name} />
          </div>

          <h1 className="detail-hero__title">{destination.name}</h1>
          <p className="detail-hero__place">
            <FiMapPin aria-hidden="true" /> {place}
          </p>
          <p className="detail-hero__tagline">{destination.tagline}</p>

          <div className="detail-hero__actions">
            <Button to={`/plan?destination=${destination.id}`} variant="accent" size="lg">{t("Plan a trip here")}</Button>
            <FavoriteButton slug={destination.id} name={destination.name} className="favorite-btn--inline" />
            <WeatherNow destinationId={destination.id} className="detail-hero__weather" />
          </div>
        </div>
      </section>

      <div className="container detail-layout">
        <div className="detail-main">
          <section className="detail-section" aria-labelledby="about-heading">
            <h2 id="about-heading" className="detail-section__title">
              About {destination.name}
            </h2>
            <p className="detail-about">{destination.description}</p>

            <ul className="detail-tags" aria-label={t("Good for")}>
              {destination.interests.map((id) => (
                <li key={id}>
                  <Badge variant="neutral">{INTEREST_LABELS[id] || id}</Badge>
                </li>
              ))}
            </ul>

            <dl className="detail-facts">
              <Fact icon={<FiCalendar />} label={t("Best season")}>
                {destination.bestSeason}
              </Fact>
              <Fact icon={<FiClock />} label={t("Suggested stay")}>
                {destination.recommendedDays} {destination.recommendedDays === 1 ? "day" : "days"}
              </Fact>
              <Fact icon={<FiTrendingUp />} label={t("Altitude")}>
                About {destination.altitudeM.toLocaleString("en")} m
              </Fact>
              <Fact icon={<FiNavigation />} label={t("Getting there")}>
                {isKathmandu
                  ? "You start here when you come from Kathmandu."
                  : `About ${access.distanceKm} km from Kathmandu, about ${access.hours} h. ${access.mode}.`}
              </Fact>
            </dl>
          </section>

          <section className="detail-section" aria-labelledby="attractions-heading">
            <h2 id="attractions-heading" className="detail-section__title">{t("Things to see")}</h2>
            <Attractions slug={destination.id} />
          </section>

          <LocalExperiences slug={destination.id} />

          <MapAndNearby destination={destination} />
        </div>

        <aside className="detail-side" aria-label={t("Costs and sources")}>
          <Card title={t("Estimated daily cost")} headingLevel="h2" actions={<Badge variant="warning">{t("Estimate")}</Badge>}>
            <ul className="detail-costs">
              {BUDGET_TIERS.map((tier) => (
                <li key={tier}>
                  <span>{TIER_LABELS[tier]}</span>
                  <strong>{formatCurrency(getDailyCost(destination, tier))}</strong>
                </li>
              ))}
            </ul>
            <p className="detail-muted">{t("Per person per day: stay, food and local transport together. Sample estimates, not quotes.")}</p>
            <Button to={`/plan?destination=${destination.id}`} block>{t("Plan a trip here")}</Button>
          </Card>

          <Card title={t("About this information")} headingLevel="h2">
            <p className="detail-muted">
              {destination.verificationStatus === "verified"
                ? "These details were checked against a source."
                : "Costs, altitude and travel times on this page are estimates and may be out of date."}
            </p>
            {destination.dataSource?.name && (
              <p className="detail-muted">
                Source:{" "}
                {destination.dataSource.url ? (
                  <a href={destination.dataSource.url} target="_blank" rel="noreferrer noopener">
                    {destination.dataSource.name}
                  </a>
                ) : (
                  destination.dataSource.name
                )}
              </p>
            )}
            {destination.sourceType && (
              <p className="detail-muted">
                {t("Kind of source")}: {sourceTypeLabel(t, destination.sourceType)}
                {destination.confidence && ` · ${t("Confidence")}: ${confidenceLabel(t, destination.confidence)}`}
              </p>
            )}
            {destination.lastVerifiedAt && (
              <p className="detail-muted">{t("Checked on {date}", { date: formatDate(destination.lastVerifiedAt.slice(0, 10)) })}</p>
            )}
            {destination.validUntil && destination.validUntil.slice(0, 10) < todayISO() && (
              <p className="detail-muted">{t("These details are past their valid-until date and need a new check.")}</p>
            )}
            {photo?.credit && <p className="detail-muted">Photo: {photo.credit}</p>}
          </Card>
        </aside>
      </div>
    </>
  );
}
