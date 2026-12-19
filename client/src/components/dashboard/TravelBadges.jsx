import { FiAward, FiCompass, FiFlag, FiHeart, FiMap, FiMapPin, FiNavigation, FiStar } from "react-icons/fi";

import Card from "../ui/Card";
import classNames from "../../utils/classNames";
import useT from "../../hooks/useT";

const ICONS = {
  "first-trip": FiNavigation,
  planner: FiMap,
  explorer: FiCompass,
  "five-places": FiMapPin,
  "wish-keeper": FiHeart,
  traveller: FiFlag,
  "all-nepal": FiStar,
};

/** The travel badges: earned ones are coloured, the rest say how to earn them. */
export default function TravelBadges({ badges }) {
  const { t } = useT();
  const earned = badges.filter((badge) => badge.earned).length;

  return (
    <Card title={t("Travel badges")} headingLevel="h2" actions={<span className="badges__count">{earned} of {badges.length}</span>}>
      <ul className="badges">
        {badges.map((badge) => {
          const Icon = ICONS[badge.id] || FiAward;
          return (
            <li key={badge.id} className={classNames("badge-tile", badge.earned && "badge-tile--earned")}>
              <span className="badge-tile__icon" aria-hidden="true">
                <Icon size={20} />
              </span>
              <span className="badge-tile__text">
                <strong>{t(badge.title)}</strong>
                <span>
                  {badge.earned ? "Earned" : `${t(badge.hint)} (${badge.have}/${badge.goal})`}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
