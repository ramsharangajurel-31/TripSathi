import { Link } from "react-router-dom";

import Logo from "./Logo";
import { FOOTER_LINK_GROUPS, SIGNED_IN_ACCOUNT_LINKS } from "../../data/navigation";
import { CONTACT, hasContact } from "../../data/siteConfig";
import useAuth from "../../hooks/useAuth";
import useT from "../../hooks/useT";

/**
 * Public site footer: brand summary, link groups and a legal line.
 * Link data comes from data/navigation.js so Navbar and Footer stay in sync.
 * Styles: .footer, .footer__* in layout.css.
 */
export default function Footer() {
  const { t } = useT();
  const { isAuthenticated } = useAuth();
  const currentYear = new Date().getFullYear();
  // Someone who is signed in should not be offered "Log in" or "Create account".
  const groups = FOOTER_LINK_GROUPS.map((group) =>
    group.title === "Account" && isAuthenticated ? { ...group, links: SIGNED_IN_ACCOUNT_LINKS } : group
  );

  return (
    <footer className="footer">
      <div className="container">
        <div className="footer__grid">
          <div className="footer__brand">
            <Logo light />
            <p>
              {t(
                "Your Intelligent Travel Companion. TripSathi helps travelers plan personalized, budget-aware itineraries across Nepal. It is a planning and decision-support tool, not a booking platform."
              )}
            </p>
          </div>

          {groups.map((group) => (
            <nav key={t(group.title)} aria-label={t(group.title)}>
              <h2 className="footer__heading">{t(group.title)}</h2>
              <ul className="footer__links">
                {group.links.map((link) => (
                  <li key={t(link.label)}>
                    <Link to={link.to}>{t(link.label)}</Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        {hasContact() && (
          <nav className="footer__contact" aria-label={t("Contact")}>
            <h2 className="footer__heading">{t("Contact")}</h2>
            <ul className="footer__links footer__links--inline">
              {CONTACT.email && (
                <li>
                  <a href={`mailto:${CONTACT.email}`}>{CONTACT.email}</a>
                </li>
              )}
              {CONTACT.phone && (
                <li>
                  <a href={`tel:${CONTACT.phone.replace(/[^+\d]/g, "")}`}>{CONTACT.phone}</a>
                </li>
              )}
              {CONTACT.whatsapp && (
                <li>
                  <a href={`https://wa.me/${CONTACT.whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noopener noreferrer">{t("WhatsApp")}</a>
                </li>
              )}
            </ul>
          </nav>
        )}

        <div className="footer__bottom">
          <p>{t("© {year} TripSathi. All rights reserved.", { year: currentYear })}</p>
          <p>{t("Made for travelers exploring Nepal.")}</p>
        </div>
      </div>
    </footer>
  );
}