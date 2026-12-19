import { NavLink } from "react-router-dom";
import { FiCompass, FiHome, FiLogIn, FiMap, FiPlus, FiUser } from "react-icons/fi";

import useAuth from "../../hooks/useAuth";
import classNames from "../../utils/classNames";
import useT from "../../hooks/useT";

/**
 * Thumb-reach navigation for phones (hidden above 768px by CSS).
 *
 * Signed out : Home, Explore, Plan, Guide, Log in
 * Signed in  : Home, Explore, Plan, My trips, Account
 *
 * "Plan" is the raised middle button, since planning is the main job of the site.
 */
export default function MobileTabBar() {
  const { t } = useT();
  const { isAuthenticated } = useAuth();

  const tabs = isAuthenticated
    ? [
        { label: "Home", to: "/", icon: FiHome, end: true },
        { label: "Explore", to: "/destinations", icon: FiCompass },
        { label: "Plan", to: "/dashboard/create-trip", icon: FiPlus, primary: true },
        { label: "My trips", to: "/dashboard/saved-trips", icon: FiMap },
        { label: "Account", to: "/dashboard", icon: FiUser, end: true },
      ]
    : [
        { label: "Home", to: "/", icon: FiHome, end: true },
        { label: "Explore", to: "/destinations", icon: FiCompass },
        { label: "Plan", to: "/plan", icon: FiPlus, primary: true },
        { label: "Guide", to: "/travel-guide", icon: FiMap },
        { label: "Log in", to: "/login", icon: FiLogIn },
      ];

  return (
    <nav className="tabbar no-print" aria-label={t("Quick navigation")}>
      {tabs.map(({ label, to, icon: Icon, end, primary }) => (
        <NavLink
          key={label}
          to={to}
          end={end}
          className={({ isActive }) =>
            classNames("tabbar__item", primary && "tabbar__item--primary", isActive && "is-active")
          }
        >
          <span className="tabbar__icon" aria-hidden="true">
            <Icon />
          </span>
          <span className="tabbar__label">{t(label)}</span>
        </NavLink>
      ))}
    </nav>
  );
}
