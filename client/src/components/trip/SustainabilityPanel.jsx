import { useEffect, useState } from "react";
import { FiWind } from "react-icons/fi";

import Card from "../ui/Card";
import { fetchSustainability } from "../../services/sustainabilityApi";
import useT from "../../hooks/useT";

const MODE_LABELS = {
  "tourist-bus": "Tourist bus",
  "private-car": "Private car or jeep",
  flight: "Domestic flight where available",
};

// Fixed advice for visitors. It does not depend on the trip's numbers.
const PRACTICES = [
  "Carry your rubbish out of villages and mountains, and refill a bottle instead of buying new ones.",
  "Stay on marked trails and keep a distance from wildlife; follow the park rules.",
  "Eat and shop locally: homestays, teahouses and village shops keep money in the community.",
  "Use less hot water and power in the mountains, where both are scarce.",
  "Ask before taking photos of people, and dress modestly at temples and monasteries.",
];

/**
 * "Travel impact": a rough estimate of the greenhouse gas from the journeys in
 * this trip, for each way of getting around. The server works the numbers out.
 * It is indicative only and is not a carbon footprint.
 */
export default function SustainabilityPanel({ trip }) {
  const { t } = useT();
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    fetchSustainability(trip.id)
      .then((result) => current && setData(result))
      .catch(() => current && setFailed(true));
    return () => {
      current = false;
    };
  }, [trip.id, trip.version]);

  const kg = (value) => t("{value} kg CO2e", { value: value.toLocaleString("en") });

  return (
    <Card title={t("Travel impact")} headingLevel="h2" className="eco">
      {failed && <p>{t("The travel impact could not be loaded.")}</p>}
      {!failed && !data && <p>{t("Checking…")}</p>}

      {data && (
        <>
          <p className="eco__total">
            <FiWind aria-hidden="true" /> <strong>{kg(data.current.kgCO2e)}</strong>{" "}
            <span>{t("for the journeys in this trip ({mode}), about {each} per person", { mode: t(MODE_LABELS[data.current.mode] ?? data.current.mode), each: kg(data.current.perPerson) })}</span>
          </p>

          <table className="eco__table">
            <caption className="sr-only">{t("The same trip with each way of getting around")}</caption>
            <thead>
              <tr>
                <th scope="col">{t("Way of getting around")}</th>
                <th scope="col">{t("Total")}</th>
                <th scope="col">{t("Per person")}</th>
              </tr>
            </thead>
            <tbody>
              {data.options.map((option) => (
                <tr key={option.mode}>
                  <th scope="row">{t(MODE_LABELS[option.mode] ?? option.mode)}{option.mode === data.current.mode ? ` (${t("chosen")})` : ""}</th>
                  <td>{kg(option.kgCO2e)}</td>
                  <td>{kg(option.perPerson)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {data.tips.length > 0 && (
            <ul className="eco__tips">
              {data.tips.map((tip) => (
                <li key={tip.mode}>
                  {t("Going by {mode} instead would save about {saved} ({percent}%).", { mode: t(MODE_LABELS[tip.mode] ?? tip.mode), saved: kg(tip.savesKg), percent: tip.percent })}
                </li>
              ))}
            </ul>
          )}

          <p className="eco__note">{t("Indicative only: travel between places, using UK Government emission factors as a stand-in. Local taxis, stays and food are not counted.")}</p>

          <h3 className="eco__subtitle">{t("Travel lightly")}</h3>
          <ul className="eco__tips">
            {PRACTICES.map((practice) => (
              <li key={practice}>{t(practice)}</li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}
