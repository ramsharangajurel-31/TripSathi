import { Link } from "react-router-dom";
import useT from "../../hooks/useT";

/** The sections of the trip page, in the order they appear. The ids are on the page. */
const TRIP_SECTIONS = [
  { id: "budget", label: "Budget" },
  { id: "risks", label: "Risks" },
  { id: "itinerary", label: "Itinerary" },
  { id: "map", label: "Map" },
  { id: "weather", label: "Weather" },
  { id: "readiness", label: "Readiness" },
  { id: "packing", label: "Packing" },
  { id: "spending", label: "Spending" },
  { id: "share", label: "Share" },
  { id: "improve", label: "Save money" },
  { id: "what-if", label: "What if" },
  { id: "history", label: "History" },
];

/**
 * "On this page": links that jump to a section of the trip page. Nothing is
 * hidden or moved; it is only a way to get around a long page. Hidden when printing.
 */
export default function TripSectionNav() {
  const { t } = useT();
  return (
    <nav className="section-nav no-print" aria-label={t("On this page")}>
      <ul className="section-nav__list">
        {TRIP_SECTIONS.map((section) => (
          <li key={section.id}>
            <Link className="section-nav__link" to={{ hash: `#trip-${section.id}` }} replace>
              {t(section.label)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
