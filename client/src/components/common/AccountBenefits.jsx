import { FiBookmark, FiCheckSquare, FiColumns, FiDollarSign, FiHeart, FiShare2 } from "react-icons/fi";

import Button from "../ui/Button";
import useAuth from "../../hooks/useAuth";
import useT from "../../hooks/useT";

const BENEFITS = [
  { icon: <FiBookmark />, title: "Save and edit trips", text: "Keep every plan and change the days any time." },
  { icon: <FiCheckSquare />, title: "Packing list", text: "A checklist made for your dates and interests." },
  { icon: <FiDollarSign />, title: "Spending tracker", text: "Compare what you spend with the plan." },
  { icon: <FiShare2 />, title: "Share by link", text: "Send your plan to friends and family." },
  { icon: <FiColumns />, title: "Compare and what-if", text: "Try other budgets, days and places." },
  { icon: <FiHeart />, title: "Favourite places", text: "Keep places you like and plan from them." },
];

/**
 * "Why create an account": what a free account adds. Shown only to visitors
 * who are not signed in.
 *
 * Props
 *  from   the page to come back to after signing up or in (default: the dashboard)
 *  id     optional anchor id
 */
export default function AccountBenefits({ from, id }) {
  const { t } = useT();
  const { isAuthenticated } = useAuth();
  if (isAuthenticated) return null;

  const state = from ? { from } : undefined;

  return (
    <section id={id} className="section benefits" aria-labelledby="benefits-title">
      <div className="container">
        <div className="section-header">
          <span className="section-header__eyebrow">{t("Free account")}</span>
          <h2 id="benefits-title" className="section-header__title">{t("Get more from every trip")}</h2>
          <p className="section-header__subtitle">{t("Planning is free without an account. Sign up to keep and use your plans.")}</p>
        </div>

        <ul className="benefits__grid">
          {BENEFITS.map((benefit) => (
            <li key={benefit.title} className="benefits__item">
              <span className="benefits__icon" aria-hidden="true">
                {benefit.icon}
              </span>
              <div>
                <h3 className="benefits__title">{benefit.title}</h3>
                <p className="benefits__text">{benefit.text}</p>
              </div>
            </li>
          ))}
        </ul>

        <div className="section-footer">
          <Button to="/register" state={state} size="lg">{t("Create a free account")}</Button>
          <Button to="/login" state={state} variant="secondary" size="lg">{t("Log in")}</Button>
        </div>
      </div>
    </section>
  );
}
