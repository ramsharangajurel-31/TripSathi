import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { FiCheckCircle, FiTrendingDown } from "react-icons/fi";

import ErrorState from "../common/ErrorState";
import FitSummary from "./FitSummary";
import SkeletonLoader from "../common/SkeletonLoader";
import Button from "../ui/Button";
import Card from "../ui/Card";
import Select from "../ui/Select";
import useServerQuery from "../../hooks/useServerQuery";
import { refreshTrips } from "../../hooks/useTrips";
import { tripPath } from "../../data/dashboardData";
import { fetchOptimization } from "../../services/planningApi";
import { toApiError } from "../../services/api";
import { saveSimulationRequest } from "../../services/tripsApi";
import formatCurrency from "../../utils/formatCurrency";
import { PRIORITY_OPTIONS } from "../../utils/fitLabels";
import useT from "../../hooks/useT";

/**
 * "Best plan for my budget": the server tries every combination of stay,
 * transport and pace and shows the best choices. "Use this plan" makes a NEW
 * trip with those choices; the original is never changed.
 */
export default function BudgetOptimizer({ trip }) {
  const { t } = useT();
  const navigate = useNavigate();
  const [creating, setCreating] = useState("");
  const [priority, setPriority] = useState("balanced");
  const { data, loading, error, reload } = useServerQuery(`${trip.id}:${trip.version}:${priority}`, (signal) =>
    fetchOptimization(trip.id, priority, signal)
  );

  const use = async (option) => {
    setCreating(option.id);
    try {
      const created = await saveSimulationRequest(trip.id, option.scenario);
      refreshTrips();
      toast.success(t("New trip created with this plan."));
      navigate(tripPath(created.id));
    } catch (failure) {
      toast.error(toApiError(failure).message);
      setCreating("");
    }
  };

  if (!data) {
    return (
      <Card title={t("Best plan for your budget")} headingLevel="h2">
        {loading && <SkeletonLoader variant="list" rows={2} />}
        {error && <ErrorState title={t("Could not work this out")} message={error.message} onRetry={reload} />}
      </Card>
    );
  }

  return (
    <Card title={t("Best plan for your budget")} headingLevel="h2">
      <p className="optimizer__intro">
        {data.fits ? (
          <>
            <FiCheckCircle aria-hidden="true" /> Your plan costs {formatCurrency(data.current.total)} and fits your {formatCurrency(data.budget)} budget. Here is how to use it better or spend less.
          </>
        ) : (
          <>
            <FiTrendingDown aria-hidden="true" /> Your plan costs {formatCurrency(data.current.total)}, which is {formatCurrency(data.current.overBy)} over your {formatCurrency(data.budget)} budget. Here are ways to fit it.
          </>
        )}
      </p>

      <Select
        label={t("What matters most to you?")}
        name="priority"
        options={PRIORITY_OPTIONS}
        value={priority}
        onChange={(event) => setPriority(event.target.value)}
        hint={t("Changes which plan is picked as the best match. It never changes your costs.")}
      />

      <ul className="optimizer">
        {data.options.map((option) => (
          <li key={option.id} className="optimizer__item">
            <h3 className="optimizer__title">{t(option.title)}</h3>
            <p className="optimizer__total">
              {formatCurrency(option.total)}
              {option.overBy > 0 ? (
                <span className="optimizer__over"> ({formatCurrency(option.overBy)} over budget)</span>
              ) : (
                <span className="optimizer__left"> ({formatCurrency(option.remaining)} left)</span>
              )}
            </p>
            <p className="optimizer__reason">{option.reason}</p>
            <FitSummary fit={option} />
            {option.changes.length > 0 ? (
              <ul className="optimizer__changes">
                {option.changes.map((change) => (
                  <li key={change}>{change}</li>
                ))}
                {option.savesVsCurrent > 0 && <li>Saves {formatCurrency(option.savesVsCurrent)}</li>}
              </ul>
            ) : (
              <p className="optimizer__reason">{t("No changes needed.")}</p>
            )}
            {option.changes.length > 0 && (
              <Button size="sm" variant="secondary" loading={creating === option.id} disabled={Boolean(creating)} onClick={() => use(option)}>
                Use this plan (makes a copy)
              </Button>
            )}
          </li>
        ))}
      </ul>

      <p className="optimizer__note">{data.disclaimer} {data.scoreDisclaimer}</p>
    </Card>
  );
}
