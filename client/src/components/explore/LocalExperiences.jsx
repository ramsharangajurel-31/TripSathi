import { FiHeart } from "react-icons/fi";

import { useActivities } from "../../hooks/useDestinations";
import { formatCurrency } from "../../utils/formatCurrency";
import useT from "../../hooks/useT";

// Fixed good-manners advice; it does not depend on the destination.
const MANNERS = [
  "Ask before taking photos of people.",
  "Dress modestly at temples and monasteries, and take off shoes and hats where asked.",
  "Walk clockwise around stupas and prayer wheels.",
  "Buy from local shops and eat at local teahouses and restaurants.",
  "Carry your rubbish out of villages and the mountains.",
];

/**
 * Activities that meet local people, food and village life for one destination
 * (tagged in the catalog). Shows nothing if the place has none.
 */
export default function LocalExperiences({ slug }) {
  const { t } = useT();
  const { activities } = useActivities();
  const items = activities.filter((activity) => activity.destinationId === slug && activity.localExperience);

  if (items.length === 0) return null;

  return (
    <section className="detail-section" aria-labelledby="local-heading">
      <h2 id="local-heading" className="detail-section__title">
        <FiHeart aria-hidden="true" /> {t("Local experiences")}
      </h2>
      <ul className="local-list">
        {items.map((activity) => (
          <li key={activity.id} className="local-list__item">
            <strong>{activity.name}</strong>
            <span className="local-list__meta">
              {activity.durationHours} h · {activity.costPerPerson === 0 ? t("Free") : `${formatCurrency(activity.costPerPerson)} ${t("per person (estimate)")}`}
            </span>
            {activity.description && <span>{activity.description}</span>}
          </li>
        ))}
      </ul>
      <h3 className="local-list__subtitle">{t("Good manners")}</h3>
      <ul>
        {MANNERS.map((tip) => (
          <li key={tip}>{t(tip)}</li>
        ))}
      </ul>
    </section>
  );
}
