import Badge from "../ui/Badge";
import { fitLabel } from "../../utils/fitLabels";
import useT from "../../hooks/useT";

/**
 * How well a plan fits what the traveller asked for: a class and the reasons.
 * `fit` comes from the server ({ classification, explanation, violations,
 * dataNotes }). The number behind the class is not shown on purpose: it is
 * worked out on estimated data and would look more precise than it is.
 */
export default function FitSummary({ fit, className = "" }) {
  const { t } = useT();
  if (!fit) return null;
  const label = fitLabel(fit.classification);

  return (
    <div className={`fit ${className}`.trim()}>
      <Badge variant={label.variant}>{label.text}</Badge>
      {fit.violations?.length > 0 && (
        <ul className="fit__problems">
          {fit.violations.map((item) => (
            <li key={item.code}>{item.message}</li>
          ))}
        </ul>
      )}
      <details className="fit__details">
        <summary>{t("Why this rating")}</summary>
        <ul>
          {fit.explanation.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <p className="fit__note">{fit.dataNotes.join(" ")}</p>
      </details>
    </div>
  );
}
