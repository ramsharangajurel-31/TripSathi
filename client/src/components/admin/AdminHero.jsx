import { Link } from "react-router-dom";
import { FiActivity, FiFlag, FiMapPin, FiUsers } from "react-icons/fi";

import { ADMIN_PATHS } from "../../data/adminNavigation";

const SHORTCUTS = [
  { to: ADMIN_PATHS.destinations, label: "Destinations", icon: <FiMapPin /> },
  { to: ADMIN_PATHS.attractions, label: "Attractions", icon: <FiFlag /> },
  { to: ADMIN_PATHS.activities, label: "Activities", icon: <FiActivity /> },
  { to: ADMIN_PATHS.users, label: "Users", icon: <FiUsers /> },
];

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

/** The top banner of the admin overview: a greeting, today's headline numbers and shortcuts. */
export default function AdminHero({ name, summary }) {
  return (
    <section className="admin-hero" aria-label="Administration summary">
      <div className="admin-hero__main">
        <p className="admin-hero__eyebrow">Administration</p>
        <h2 className="admin-hero__title">
          {greeting()}, {name}
        </h2>
        <p className="admin-hero__summary">{summary}</p>
      </div>
      <nav className="admin-hero__links" aria-label="Shortcuts">
        {SHORTCUTS.map((item) => (
          <Link key={item.to} to={item.to} className="admin-hero__link">
            {item.icon}
            {item.label}
          </Link>
        ))}
      </nav>
    </section>
  );
}
