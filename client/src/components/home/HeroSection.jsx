import { FiCompass } from "react-icons/fi";

import { useState } from "react";
import Button from "../ui/Button";
import HeroPlanner from "./HeroPlanner";
import useServerQuery from "../../hooks/useServerQuery";
import { fetchDestinationFacets } from "../../services/catalogApi";

// Background photo. The first picture that loads is used:
//  1. client/public/images/hero.jpg: your own copy (about 1920 px wide, under
//     400 KB). Save the photo there and the page uses it, and is faster.
//  2. "Pokhara at dawn" (Himalayas reflected in Phewa Lake) from Wikimedia
//     Commons, with its credit link.
// If neither loads, the solid navy hero is shown. If you use a photo that is
// not from Commons, add its credit in the "own" entry below.
const HERO_SOURCES = [
  { src: "/images/hero.jpg", credit: null },
  {
    src: "https://commons.wikimedia.org/wiki/Special:FilePath/Pokhara_at_dawn.jpg?width=1920",
    credit: {
      label: "Photo: Pokhara at dawn, Wikimedia Commons",
      url: "https://commons.wikimedia.org/wiki/File:Pokhara_at_dawn.jpg",
    },
  },
];

/** The hero photo: tries each source in turn, and shows nothing if all fail. */
function HeroPhoto() {
  const [index, setIndex] = useState(0);
  const source = HERO_SOURCES[index];
  if (!source) return null;

  return (
    <>
      <div className="hero__media" aria-hidden="true">
        <img
          key={source.src}
          className="hero__photo"
          src={source.src}
          alt=""
          fetchPriority="high"
          decoding="async"
          onError={() => setIndex((value) => value + 1)}
        />
      </div>
      <div className="hero__overlay" aria-hidden="true" />
      {source.credit && (
        <a className="hero__credit" href={source.credit.url} target="_blank" rel="noopener noreferrer">
          {source.credit.label}
        </a>
      )}
    </>
  );
}

/**
 * Landing page hero: headline, supporting text, primary actions, key facts
 * and the trip starter (budget planner or a written description).
 *
 * Props
 *  onQuickSearch  function(values): the budget planner was submitted
 */
export default function HeroSection({ onQuickSearch }) {
  // Counts come from the server, so they grow as destinations are added.
  const { data: facets } = useServerQuery("destination-facets", fetchDestinationFacets);
  const districts = facets ? new Set(facets.provinces.flatMap((item) => item.districts.map((d) => d.name))).size : 0;

  const stats = [
    { value: facets ? facets.total : "–", label: "Destinations across Nepal" },
    { value: facets ? facets.provinces.length : "–", label: "Provinces covered" },
    { value: facets && districts > 0 ? districts : "–", label: "Districts with places to visit" },
  ];

  return (
    <section className="hero" aria-labelledby="hero-title">
      <HeroPhoto />

      <div className="container hero__inner">
        <div>
          <p className="hero__eyebrow">
            <FiCompass aria-hidden="true" />
            Your Intelligent Travel Companion
          </p>

          <h1 id="hero-title" className="hero__title">
            Plan your perfect trip across <span>Nepal</span>
          </h1>

          <p className="hero__text">
            Tell TripSathi your budget, dates and interests. It builds a
            day-by-day itinerary with a clear cost breakdown, so you can compare
            options and decide with confidence.
          </p>

          <div className="hero__actions">
            <Button to="/plan" variant="accent" size="lg">
              Plan your trip
            </Button>
            <Button to="/destinations" variant="outline-light" size="lg">
              Explore destinations
            </Button>
          </div>

          <dl className="hero__stats">
            {stats.map((stat) => (
              <div key={stat.label}>
                <dt className="sr-only">{stat.label}</dt>
                <dd className="hero__stat-value">{stat.value}</dd>
                <dd className="hero__stat-label" aria-hidden="true">
                  {stat.label}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <HeroPlanner onSearch={onQuickSearch} />
      </div>
    </section>
  );
}