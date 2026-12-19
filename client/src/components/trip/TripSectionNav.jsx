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
  { id: "eco", label: "Travel impact" },
  { id: "share", label: "Share", ownerOnly: true },
  { id: "people", label: "People" },
  { id: "comments", label: "Comments" },
  { id: "improve", label: "Save money", ownerOnly: true },
  { id: "what-if", label: "What if", ownerOnly: true },
  { id: "history", label: "History", ownerOnly: true },
];

/**
 * "On this page": links that jump to a section of the trip page. Nothing is
 * hidden or moved (people who were invited to a trip do not see the owner-only sections); it is only a way to get around a long page. Hidden when printing.
 */
export default function TripSectionNav({ isOwner = true }) {
  const { t } = useT();
  return (
    <nav className="section-nav no-print" aria-label={t("On this page")}>
      <ul className="section-nav__list">
        {TRIP_SECTIONS.filter((section) => isOwner || !section.ownerOnly).map((section) => (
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
