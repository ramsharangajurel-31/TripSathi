import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { FiLogOut, FiMenu, FiX } from "react-icons/fi";
import useLogout from "../../hooks/useLogout";

import Logo from "./Logo";
import LanguageSwitch from "./LanguageSwitch";
import ThemeToggle from "./ThemeToggle";
import UserMenu from "./UserMenu";
import { getAccountLinks } from "../../utils/accountLinks";
import Button from "../ui/Button";
import classNames from "../../utils/classNames";
import getInitials from "../../utils/getInitials";
import useActiveSection from "../../hooks/useActiveSection";
import useAuth from "../../hooks/useAuth";
import useT from "../../hooks/useT";
import { PUBLIC_NAV_LINKS } from "../../data/navigation";
import { getHomePath } from "../../utils/authRedirect";
import { ROLES } from "../../data/demoUsers";

/**
 * Public site navigation bar with a responsive mobile menu.
 *
 * Signed out : Log in / Get started buttons
 * Signed in  : Dashboard (or Admin panel) button + account dropdown
 *
 * - Desktop: logo, links, actions
 * - Tablet and phone (≤ 768px): hamburger button opens a menu panel that
 *   also contains the account section
 * - The menu closes on link click, Escape, and when the screen grows wider
 */
export default function Navbar() {
  const { t } = useT();
  const [menuOpen, setMenuOpen] = useState(false);
  const toggleRef = useRef(null);
 
    const { user, isAuthenticated } = useAuth();
  const logout = useLogout();

  // On the home page, the section being read ("how-it-works", "features") is marked in the bar.
  const { pathname } = useLocation();
  const sectionIds = PUBLIC_NAV_LINKS.filter((link) => link.to.includes("#")).map((link) => link.to.split("#")[1]);
  const activeSection = useActiveSection(sectionIds, pathname === "/");

  const closeMenu = () => setMenuOpen(false);

  const handleLogout = () => {
    setMenuOpen(false);
    logout();
  };
  
  useEffect(() => {
    const query = window.matchMedia("(min-width: 769px)");
    const handleChange = (event) => {
      if (event.matches) setMenuOpen(false);
    };
    query.addEventListener("change", handleChange);
    return () => query.removeEventListener("change", handleChange);
  }, []);

  useEffect(() => {
    if (!menuOpen) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        if (toggleRef.current) toggleRef.current.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [menuOpen]);

  // Hash links (e.g. "/#features") are marked while their section is on screen;
  // page links use NavLink so the current page is highlighted. "Home" gives way
  // to the section being read.
  const renderLink = ({ label, to, end }) => {
    if (to.includes("#")) {
      const current = activeSection === to.split("#")[1];
      return (
        <Link
          key={label}
          to={to}
          className={classNames("navbar__link", current && "is-active")}
          aria-current={current ? "location" : undefined}
          onClick={closeMenu}
        >
          {t(label)}
        </Link>
      );
    }

    return (
      <NavLink
        key={label}
        to={to}
        end={end}
        className={({ isActive }) =>
          classNames("navbar__link", isActive && !(to === "/" && activeSection) && "is-active")
        }
        onClick={closeMenu}
      >
        {t(label)}
      </NavLink>
    );
  };

  const homePath = isAuthenticated ? getHomePath(user) : "/";
  const homeLabel =
    isAuthenticated && user.role === ROLES.admin ? t("Admin panel") : t("Dashboard");

  return (
    <header className="navbar">
      <div className="container navbar__inner">
        <Logo onClick={closeMenu} />

        <nav className="navbar__links" aria-label={t("Main navigation")}>
          {PUBLIC_NAV_LINKS.map(renderLink)}
        </nav>

        <div className="navbar__actions">
          <LanguageSwitch />
          <ThemeToggle />
          {isAuthenticated ? (
            <>
              <Button to={homePath} variant="secondary" size="sm">
                {homeLabel}
              </Button>
              <UserMenu user={user} onLogout={handleLogout} />
            </>
          ) : (
            <>
              <Button to="/login" variant="ghost">
                {t("Log in")}
              </Button>
              <Button to="/register">{t("Get started")}</Button>
            </>
          )}
        </div>

        <button
          ref={toggleRef}
          type="button"
          className="navbar__toggle"
          onClick={() => setMenuOpen((open) => !open)}
          aria-label={menuOpen ? t("Close menu") : t("Open menu")}
          aria-expanded={menuOpen}
          aria-controls="mobile-menu"
        >
          {menuOpen ? (
            <FiX size={22} aria-hidden="true" />
          ) : (
            <FiMenu size={22} aria-hidden="true" />
          )}
        </button>
      </div>

      {menuOpen && (
        <nav
          id="mobile-menu"
          className="navbar__mobile"
          aria-label={t("Mobile navigation")}
        >
          {PUBLIC_NAV_LINKS.map(renderLink)}

          <LanguageSwitch className="lang-switch--row" />
          <ThemeToggle className="theme-toggle--row" />

          {isAuthenticated ? (
            <div className="navbar__mobile-actions">
              <div className="navbar__mobile-user">
                <span className="avatar" aria-hidden="true">
                  {getInitials(user.fullName)}
                </span>
                <div>
                  <p className="user-menu__header-name">{user.fullName}</p>
                  <p className="user-menu__header-email">{user.email}</p>
                </div>
              </div>

              {getAccountLinks(user).map((link) => (
                <Link
                  key={link.to}
                  to={link.to}
                  className="navbar__link"
                  onClick={closeMenu}
                >
                  {t(link.label)}
                </Link>
              ))}

              <Button
                variant="outline-danger"
                block
                leftIcon={<FiLogOut />}
                onClick={handleLogout}
              >
                {t("Log out")}
              </Button>
            </div>
          ) : (
            <div className="navbar__mobile-actions">
              <Button to="/login" variant="secondary" block onClick={closeMenu}>
                {t("Log in")}
              </Button>
              <Button to="/register" block onClick={closeMenu}>
                {t("Get started")}
              </Button>
            </div>
          )}
        </nav>
      )}
    </header>
  );
}