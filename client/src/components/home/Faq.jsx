import { Link } from "react-router-dom";

import { FAQ_ITEMS } from "../../data/faq";
import useT from "../../hooks/useT";

/**
 * "Questions and answers": how costs are worked out, what is not included and
 * what the estimated and verified labels mean. Plain <details> elements, so it
 * works with the keyboard and without any script.
 */
export default function Faq() {
  const { t } = useT();
  return (
    <section id="faq" className="section section--muted" aria-labelledby="faq-title">
      <div className="container">
        <div className="section-header">
          <span className="section-header__eyebrow">{t("Good to know")}</span>
          <h2 id="faq-title" className="section-header__title">{t("Questions and answers")}</h2>
          <p className="section-header__subtitle">{t("How we work out costs, and what an estimate does and does not cover.")}</p>
        </div>

        <div className="faq">
          {FAQ_ITEMS.map((item) => (
            <details key={item.question} className="faq__item">
              <summary className="faq__question">{item.question}</summary>
              <p className="faq__answer">{item.answer}</p>
            </details>
          ))}
        </div>

        <p className="faq__more">{t("Planning a trek or going high? Read the")}{" "}<Link to="/travel-guide">{t("travel guide")}</Link>.
        </p>
      </div>
    </section>
  );
}
