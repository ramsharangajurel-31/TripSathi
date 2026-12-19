import { Link } from "react-router-dom";
import { FiAlertCircle, FiArrowRight, FiCheckCircle } from "react-icons/fi";

import Card from "../ui/Card";
import { ADMIN_PATHS } from "../../data/adminNavigation";

/**
 * "Needs attention": what is missing from the catalog travelers see. Each
 * line with a problem links to the page that fixes it. `health` is the
 * server's counts of active records.
 */
export default function CatalogHealth({ health }) {
  const checks = [
    { id: "photo", count: health.destinationsNoPhoto, text: "destinations have no photo", to: `${ADMIN_PATHS.destinations}?check=photo` },
    { id: "dloc", count: health.destinationsNoLocation, text: "destinations have no map location", to: `${ADMIN_PATHS.destinations}?check=location` },
    { id: "aloc", count: health.attractionsNoLocation, text: "attractions have no map location", to: `${ADMIN_PATHS.attractions}?check=location` },
  ];
  const problems = checks.filter((check) => check.count > 0);

  return (
    <Card title="Needs attention" headingLevel="h2">
      {problems.length === 0 ? (
        <p className="health__ok">
          <FiCheckCircle aria-hidden="true" /> Every active destination has a photo and a map location.
        </p>
      ) : (
        <ul className="health">
          {problems.map((check) => (
            <li key={check.id}>
              <Link to={check.to} className="health__row">
                <FiAlertCircle className="health__icon" aria-hidden="true" />
                <span>
                  <strong>{check.count}</strong> {check.text}
                </span>
                <FiArrowRight aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className="health__note">
        {health.destinationsUnverified} destinations and {health.attractionsUnverified} attractions are still marked as
        estimates, not verified data.
      </p>
    </Card>
  );
}
