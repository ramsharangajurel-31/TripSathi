import { Link } from "react-router-dom";
import { FiAlertCircle, FiArrowRight, FiCheckCircle } from "react-icons/fi";

import Card from "../ui/Card";
import { ADMIN_PATHS } from "../../data/adminNavigation";

const dataTab = (tab) => `${ADMIN_PATHS.dataSources}?tab=${tab}`;

/**
 * "Needs attention": what is missing from, or still only estimated in, the data
 * travelers and the planner rely on. Each line with a problem links to the page
 * that fixes it. `health` is the server's counts of active records.
 *
 * Two groups: the catalog (photos, locations) and the planner's reference data
 * (fees, travel legs, risk profiles, festival dates). Older servers do not send
 * the second group, so a missing number is simply skipped, never shown as 0.
 */
export default function CatalogHealth({ health }) {
  const has = (value) => Number.isInteger(value);

  const checks = [
    { id: "photo", count: health.destinationsNoPhoto, text: "destinations have no photo", to: `${ADMIN_PATHS.destinations}?check=photo` },
    { id: "dloc", count: health.destinationsNoLocation, text: "destinations have no map location", to: `${ADMIN_PATHS.destinations}?check=location` },
    { id: "aloc", count: health.attractionsNoLocation, text: "attractions have no map location", to: `${ADMIN_PATHS.attractions}?check=location` },
    { id: "fee", count: health.attractionsFeeUnknown, text: "attractions have an unknown entry fee", to: `${ADMIN_PATHS.attractions}?fee=unknown` },
    { id: "festival", count: health.festivalDatesPending, text: "festival dates are waiting for you to check them against the source", to: dataTab("festivals") },
    { id: "park", count: health.parkFeesUnverified, text: "park entry fees are awaiting verification", to: dataTab("parks") },
    { id: "legs", count: health.routeLegsEstimated, text: "travel legs are only sample estimates", to: dataTab("legs") },
  ];
  // No profiles at all is a different problem from profiles that are only drafts.
  if (has(health.riskProfilesTotal) && health.riskProfilesTotal === 0) {
    checks.push({ id: "risk-none", count: "No", text: "risk profiles are loaded, so the planner has no hazard or closure warnings (run npm run seed:risk in the server folder)", to: dataTab("risks") });
  } else if (has(health.riskProfilesUnverified)) {
    checks.push({ id: "risk", count: health.riskProfilesUnverified, text: "risk profiles are drafts waiting for review", to: dataTab("risks") });
  }

  const problems = checks.filter((check) => check.count === "No" || check.count > 0);

  return (
    <Card title="Needs attention" headingLevel="h2">
      {problems.length === 0 ? (
        <p className="health__ok">
          <FiCheckCircle aria-hidden="true" /> Nothing needs attention: photos, locations and reference data are all in place.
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
