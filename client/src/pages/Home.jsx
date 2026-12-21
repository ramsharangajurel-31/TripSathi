import { useState } from "react";

import AccountBenefits from "../components/common/AccountBenefits";
import FestivalCalendar from "../components/common/FestivalCalendar";
import Reveal from "../components/common/Reveal";
import BudgetMatches from "../components/home/BudgetMatches";
import HeroSection from "../components/home/HeroSection";
import TravelEssentials from "../components/home/TravelEssentials";
import SampleItineraries from "../components/home/SampleItineraries";
import TripTemplates from "../components/common/TripTemplates";
import TripTypes from "../components/home/TripTypes";
import SeasonalPicks from "../components/home/SeasonalPicks";
import PopularDestinations from "../components/home/PopularDestinations";
import Faq from "../components/home/Faq";
import ExploreMap from "../components/home/ExploreMap";
import ProvinceExplorer from "../components/home/ProvinceExplorer";
import HowItWorks from "../components/home/HowItWorks";
import WhyTripSathi from "../components/home/WhyTripSathi";
import Button from "../components/ui/Button";
import { FAQ_JSON_LD } from "../data/faq";
import useAuth from "../hooks/useAuth";
import useSeo from "../hooks/useSeo";
import useT from "../hooks/useT";

/**
 * Landing page. Section order:
 *   Hero → (budget matches) → Best places this month → Trip types → Popular
 *   destinations → Ready-made trips → Provinces → Map → Travel essentials →
 *   How it works → Why TripSathi → Questions → Call to action
 *
 * Each section owns its content and reads its data from data/destinations.js,
 * so this file only composes them.
 */
function CallToAction() {
  const { t } = useT();
  const { isAuthenticated } = useAuth();
  return (
    <section className="section" aria-labelledby="cta-title">
      <div className="container">
        <div className="cta-band">
          <h2 id="cta-title" className="cta-band__title">{t("Ready to plan your Nepal trip?")}</h2>
          <p className="cta-band__text">
            {isAuthenticated
              ? t("Start a new plan, or open the trips you have saved.")
              : t("Start now and see your itinerary and its cost without an account. Create one later to save, compare and edit your plans.")}
          </p>
          <div className="cta-band__actions">
            {isAuthenticated ? (
              <>
                <Button to="/dashboard/create-trip" variant="light" size="lg">{t("Plan a trip")}</Button>
                <Button to="/dashboard/saved-trips" variant="outline-light" size="lg">{t("My trips")}</Button>
              </>
            ) : (
              <>
                <Button to="/plan" variant="light" size="lg">{t("Plan a trip")}</Button>
                <Button to="/register" variant="outline-light" size="lg">{t("Create an account")}</Button>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

export default function Home() {
  // The budget planner's answer, shown right under the hero until it is hidden.
  const [quickQuery, setQuickQuery] = useState(null);
  useSeo({ jsonLd: FAQ_JSON_LD });

  return (
    <>
      <HeroSection onQuickSearch={setQuickQuery} />
      {quickQuery && <BudgetMatches query={quickQuery} onClose={() => setQuickQuery(null)} />}
      <Reveal>
        <SeasonalPicks />
      </Reveal>
      <Reveal>
        <section className="section">
          <div className="container">
            <FestivalCalendar planPath="/plan" />
          </div>
        </section>
      </Reveal>
      <Reveal>
        <TripTemplates target="/plan" />
        <TripTypes />
      </Reveal>
      <Reveal>
        <PopularDestinations />
      </Reveal>
      <Reveal>
        <SampleItineraries />
      </Reveal>
      <Reveal>
        <ProvinceExplorer />
      </Reveal>
      <Reveal>
        <ExploreMap />
      </Reveal>
      <Reveal>
        <TravelEssentials />
      </Reveal>
      <Reveal>
        <HowItWorks />
      </Reveal>
      <Reveal>
        <WhyTripSathi />
      </Reveal>
      <Reveal>
        <AccountBenefits />
      </Reveal>
      <Reveal>
        <Faq />
      </Reveal>
      <Reveal>
        <CallToAction />
      </Reveal>
    </>
  );
}