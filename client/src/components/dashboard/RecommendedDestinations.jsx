import { FiEyeOff } from "react-icons/fi";
import { Link } from "react-router-dom";

import Card from "../ui/Card";
import SafeImage from "../common/SafeImage";
import { DASHBOARD_PATHS } from "../../data/dashboardData";
import useT from "../../hooks/useT";

/**
 * Destinations the user has not planned yet, with the reasons they were chosen
 * (see server/src/services/recommendationRules.js). Each item opens the trip
 * wizard with the destination preselected. "Not for me" hides one; the list
 * then shows the next best place.
 *
 * recommendations  [{ destination, reasons: [{ type, labels? }] }]
 * hiddenCount      how many are hidden (shows the "show again" button)
 * onHide(id), onShowAll()   optional: without them the buttons are not shown
 */
export default function RecommendedDestinations({ recommendations, hiddenCount = 0, onHide, onShowAll }) {
  const { t } = useT();

  const reasonText = ({ type, labels = [] }) => {
    const list = labels.slice(0, 3).map((label) => t(label)).join(", ");
    if (type === "interest") return t("Matches your interests: {list}", { list });
    if (type === "trip-interest") return t("Like your earlier trips: {list}", { list });
    if (type === "budget") return t("Fits your budget level");
    if (type === "intensity") return t("Suits your activity level");
    if (type === "favorite") return t("One of your favourites");
    return "";
  };

  if (recommendations.length === 0 && hiddenCount === 0) return null;

  return (
    <Card title={t("Recommended for you")} headingLevel="h2" padded={false}>
      <ul className="reco-list">
        {recommendations.map(({ destination, reasons = [] }) => {
          const text = reasons.slice(0, 2).map(reasonText).filter(Boolean).join(" · ");
          return (
            <li key={destination.id} className="reco-row">
              <Link
                to={`${DASHBOARD_PATHS.createTrip}?destination=${destination.id}`}
                className="reco-item"
                aria-label={t("Plan a trip to {name}", { name: destination.name })}
              >
                <span className="reco-item__media">
                  <SafeImage src={destination.image} alt="" />
                </span>
                <span>
                  <span className="reco-item__name">{destination.name}</span>
                  <span className="reco-item__text">{text || t("A good place to start")}</span>
                </span>
              </Link>
              {onHide && (
                <button
                  type="button"
                  className="reco-hide"
                  onClick={() => onHide(destination.id)}
                  aria-label={t("Not for me: {name}", { name: destination.name })}
                  title={t("Not for me")}
                >
                  <FiEyeOff aria-hidden="true" />
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {hiddenCount > 0 && onShowAll && (
        <p className="reco-footer">
          <button type="button" className="reco-link" onClick={onShowAll}>
            {t("Show {count} hidden places again", { count: hiddenCount })}
          </button>
        </p>
      )}
    </Card>
  );
}
