import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import useCurrentWeather from "../../hooks/useCurrentWeather";
import useServerQuery from "../../hooks/useServerQuery";
import { fetchMapAttractions, fetchMapPlaces } from "../../services/mapsApi";
import useT from "../../hooks/useT";

// The map library is large: it is only loaded once this section is near the screen.
const NepalMap = lazy(() => import("./NepalMap"));

/**
 * "Explore Nepal" section of the home page: a map with a pin for each
 * destination. Nothing is requested until the section is about to be seen.
 * If the map cannot load, the section is simply left out.
 */
export default function ExploreMap() {
  const { t } = useT();
  const navigate = useNavigate();
  const sectionRef = useRef(null);
  const [near, setNear] = useState(false);
  const { getFor } = useCurrentWeather();

  useEffect(() => {
    const section = sectionRef.current;
    if (!section || typeof IntersectionObserver === "undefined") {
      // Very old browsers: load straight away.
      const timer = window.setTimeout(() => setNear(true), 0);
      return () => window.clearTimeout(timer);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setNear(true);
          observer.disconnect();
        }
      },
      { rootMargin: "300px" }
    );
    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  const { data: places, error } = useServerQuery("home-map-places", fetchMapPlaces, { enabled: near });
  // Attractions are a bonus layer: if they cannot load, the map still works without them.
  const { data: attractions } = useServerQuery("home-map-attractions", fetchMapAttractions, { enabled: near });

  if (error || (places && places.length === 0)) return null;

  return (
    <section ref={sectionRef} id="map" className="section section--muted" aria-labelledby="map-title">
      <div className="container">
        <div className="section-header">
          <span className="section-header__eyebrow">{t("Explore Nepal")}</span>
          <h2 id="map-title" className="section-header__title">{t("See where each place is")}</h2>
          <p className="section-header__subtitle">{t("Hover a pin for the place and the weather right now. Select it to start planning there, or select a province to explore it.")}</p>
        </div>

        {places ? (
          <Suspense fallback={<div className="trip-map trip-map--home trip-map--loading" role="status">{t("Loading map...")}</div>}>
            <NepalMap
              places={places}
              attractions={attractions ?? []}
              getWeather={getFor}
              onPlan={(slug) => navigate(`/plan?destination=${encodeURIComponent(slug)}`)}
              onProvince={(name) => navigate(`/destinations?province=${encodeURIComponent(`${name} Province`)}`)}
            />
          </Suspense>
        ) : (
          <div className="trip-map trip-map--home trip-map--loading" role="status">{t("Loading map...")}</div>
        )}
      </div>
    </section>
  );
}
