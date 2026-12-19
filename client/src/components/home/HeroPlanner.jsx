import { useId, useState } from "react";

import QuickPlanner from "./QuickPlanner";
import SearchTrip from "./SearchTrip";
import useT from "../../hooks/useT";

const TABS = [
  { id: "budget", label: "Budget planner" },
  { id: "describe", label: "Describe your trip" },
];

/**
 * The card in the hero: two ways to start a trip, as tabs.
 * Arrow keys move between the tabs (Home and End jump to the first and last).
 */
export default function HeroPlanner({ onSearch }) {
  const { t } = useT();
  const [active, setActive] = useState("budget");
  const base = useId();

  const handleKeyDown = (event) => {
    const index = TABS.findIndex((tab) => tab.id === active);
    const keys = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: TABS.length - 1 };
    if (!(event.key in keys)) return;

    event.preventDefault();
    const next = TABS[(keys[event.key] + TABS.length) % TABS.length];
    setActive(next.id);
    document.getElementById(`${base}-tab-${next.id}`)?.focus();
  };

  return (
    <div className="hero-planner">
      <div className="hero-planner__tabs" role="tablist" aria-label={t("Start your trip")} onKeyDown={handleKeyDown}>
        {TABS.map((tab) => (
          <button
            key={tab.id}
            id={`${base}-tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={active === tab.id}
            aria-controls={`${base}-panel-${tab.id}`}
            tabIndex={active === tab.id ? 0 : -1}
            className={`hero-planner__tab${active === tab.id ? " is-active" : ""}`}
            onClick={() => setActive(tab.id)}
          >
            {t(tab.label)}
          </button>
        ))}
      </div>

      {TABS.map((tab) => (
        <div
          key={tab.id}
          id={`${base}-panel-${tab.id}`}
          role="tabpanel"
          aria-labelledby={`${base}-tab-${tab.id}`}
          hidden={active !== tab.id}
        >
          {tab.id === "budget" ? <QuickPlanner onSearch={onSearch} /> : <SearchTrip />}
        </div>
      ))}
    </div>
  );
}
