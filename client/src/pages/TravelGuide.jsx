import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { FiExternalLink } from "react-icons/fi";

import Button from "../components/ui/Button";
import Card from "../components/ui/Card";
import { GUIDE_REVIEWED, GUIDE_SECTIONS, GUIDE_SOURCES, PACKING_LIST } from "../data/travelGuide";
import useSeo from "../hooks/useSeo";
import useT from "../hooks/useT";

/**
 * Travel guide: permits, altitude, seasons, transport, money, respect and a
 * packing checklist. Links such as /travel-guide#permits scroll to a section.
 */
export default function TravelGuide() {
  const { t } = useT();
  useSeo({
    title: "Travel guide for Nepal",
    description:
      "Permits and rules, altitude and health, best time to visit, getting around, money and a packing checklist for travelling in Nepal.",
  });
  const { hash } = useLocation();

  useEffect(() => {
    if (!hash) return;
    const target = document.getElementById(decodeURIComponent(hash.slice(1)));
    if (!target) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }, [hash]);

  const anchors = [...GUIDE_SECTIONS, { id: "packing", title: "Packing checklist" }];

  return (
    <>
      <section className="explore-hero">
        <div className="container">
          <h1 className="explore-hero__title">{t("Travel guide for Nepal")}</h1>
          <p className="explore-hero__text">
            The basics before you go: permits, altitude, seasons, getting around and what to pack. Reviewed {GUIDE_REVIEWED}.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="container guide">
          <nav className="guide__nav" aria-label={t("On this page")}>
            {anchors.map((section) => (
              <a key={section.id} href={`#${section.id}`} className="chip">
                {section.title}
              </a>
            ))}
          </nav>

          <div className="guide__sections">
            {GUIDE_SECTIONS.map((section) => (
              <Card key={section.id} as="section" id={section.id} className="guide__card" aria-labelledby={`${section.id}-title`}>
                <h2 id={`${section.id}-title`} className="guide__title">
                  {section.title}
                </h2>
                <p className="guide__summary">{section.summary}</p>
                <ul className="guide__points">
                  {section.points.map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
              </Card>
            ))}

            <Card as="section" id="packing" className="guide__card" aria-labelledby="packing-title">
              <h2 id="packing-title" className="guide__title">{t("Packing checklist")}</h2>
              <p className="guide__summary">{t("Tick things off as you pack. Adjust for the season and how high you will go.")}</p>
              <div className="guide__packing">
                {PACKING_LIST.map((group) => (
                  <fieldset key={group.group} className="guide__group">
                    <legend>{group.group}</legend>
                    {group.items.map((item) => (
                      <label key={item} className="guide__check">
                        <input type="checkbox" /> {item}
                      </label>
                    ))}
                  </fieldset>
                ))}
              </div>
            </Card>
          </div>

          <aside className="guide__sources" aria-labelledby="sources-title">
            <h2 id="sources-title" className="guide__title">{t("Check the official sources")}</h2>
            <p>
              Rules and fees change. This guide is general information, reviewed {GUIDE_REVIEWED}, and is not legal or
              medical advice.
            </p>
            <ul>
              {GUIDE_SOURCES.map((source) => (
                <li key={source.url}>
                  <a href={source.url} target="_blank" rel="noopener noreferrer">
                    {source.label} <FiExternalLink aria-hidden="true" size={14} />
                  </a>
                </li>
              ))}
            </ul>
            <Button to="/plan" variant="primary">{t("Plan a trip")}</Button>
          </aside>
        </div>
      </section>
    </>
  );
}
