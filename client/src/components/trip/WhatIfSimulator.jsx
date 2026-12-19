import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import {
  FiAlertTriangle,
  FiInfo,
  FiCopy,
  FiRotateCcw,
  FiSliders,
  FiX,
} from "react-icons/fi";

import Badge from "../ui/Badge";
import Button from "../ui/Button";
import Card from "../ui/Card";
import ConfirmDialog from "../common/ConfirmDialog";
import Input from "../ui/Input";
import Select from "../ui/Select";
import { Counter } from "./BudgetStep";
import { ACTIVITY_SLOTS } from "../../data/activities";
import {
  ACCOMMODATION_OPTIONS,
  INTENSITY_OPTIONS,
  PACE_OPTIONS,
  TRANSPORT_OPTIONS,
  TRIP_LIMITS,
} from "../../data/tripOptions";
import useDestinations from "../../hooks/useDestinations";
import useServerQuery from "../../hooks/useServerQuery";
import { refreshTrips } from "../../hooks/useTrips";
import { toApiError } from "../../services/api";
import { simulateRequest } from "../../services/planningApi";
import { describeFitChange, fitLabel, riskLabel } from "../../utils/fitLabels";
import { saveSimulationRequest } from "../../services/tripsApi";
import { toScenarioBody } from "../../utils/tripPayload";
import { tripPath } from "../../data/dashboardData";
import { formatCurrency } from "../../utils/formatCurrency";
import { getMinimumTripDays } from "../../utils/tripGenerator";
import {
  CHILD_FACTOR,
  getDayActivities,
  getDayCosts,
} from "../../utils/tripUtils";
import {
  WHAT_IF_DISCLAIMER,
  getScenarioDefaults,
  hasChanges,
  itemKey,
  validateScenario,
} from "../../utils/whatIfUtils";
import classNames from "../../utils/classNames";
import useT from "../../hooks/useT";

const toOptions = (list) => list.map((item) => ({ value: item.id, label: item.label }));

const SLOT_LABELS = Object.fromEntries(ACTIVITY_SLOTS.map((slot) => [slot.id, slot.label]));

const COST_ROWS = [
  { key: "transport", label: "Transportation" },
  { key: "accommodation", label: "Accommodation" },
  { key: "food", label: "Food" },
  { key: "activities", label: "Activities" },
  { key: "parkFees", label: "Park entry fees", optional: true },
  { key: "misc", label: "Miscellaneous" },
  { key: "total", label: "Total estimated expenses", strong: true },
];

// "+NPR 2,520" / "−NPR 2,520". Colour helps, but the sign carries the meaning.
function describeDelta(value, goodWhenPositive = false) {
  if (value === 0) return { text: "No change", className: "delta" };

  const sign = value > 0 ? "+" : "−";
  const good = goodWhenPositive ? value > 0 : value < 0;

  return {
    text: `${sign}${formatCurrency(Math.abs(value))}`,
    className: classNames("delta", good ? "delta--good" : "delta--bad"),
  };
}

const describeRemaining = (remaining) =>
  remaining < 0
    ? `Over by ${formatCurrency(Math.abs(remaining))}`
    : formatCurrency(remaining);

// The checklist of the trip as it is now (shown until the server has answered).
const listTripActivities = (trip) =>
  trip.days.flatMap((day) =>
    ACTIVITY_SLOTS.flatMap(({ id: slot, label }) =>
      (day.slots?.[slot] || []).map((item) => ({
        key: itemKey(item),
        name: item.name,
        dayNumber: day.dayNumber,
        slotLabel: label,
        costPerPerson: item.costPerPerson || 0,
      }))
    )
  );

function SimulatorBody({ trip, onClose }) {
  const { t } = useT();
  const initial = useMemo(() => {
    const defaults = getScenarioDefaults(trip);
    return { ...defaults, budgetTotal: String(defaults.budgetTotal) };
  }, [trip]);

  const [scenario, setScenario] = useState(initial);

  // Field problems are found right away in the browser; the server is only
  // asked about a scenario that passes these checks.
  const fieldErrors = useMemo(() => validateScenario(trip, scenario), [trip, scenario]);
  const hasFieldErrors = Object.keys(fieldErrors).length > 0;
  const changed = hasChanges(trip, scenario);

  const body = useMemo(() => toScenarioBody(scenario), [scenario]);

  const {
    data: result,
    loading,
    error: requestError,
    reload,
  } = useServerQuery(
    `${trip.id}:${trip.version}:${JSON.stringify(body)}`,
    (signal) => simulateRequest(trip.id, body, signal),
    { delay: 400, enabled: !hasFieldErrors }
  );

  // The latest answer stays on screen while a newer one is on its way.
  const view = hasFieldErrors ? null : result;
  const hasFigures = Boolean(view);
  const updating = loading && hasFigures;

  const update = (changes) => setScenario((previous) => ({ ...previous, ...changes }));

  const navigate = useNavigate();
  const [confirmOpen, setConfirmOpen] = useState(false);

  // The server plans the scenario again and saves it as a NEW trip.
  const handleCreateTrip = async () => {
    if (!hasFigures) return;
    setConfirmOpen(false);

    try {
      const created = await saveSimulationRequest(trip.id, body);
      refreshTrips();
      toast.success(t("New trip created from your simulation."));
      navigate(tripPath(created.id));
    } catch (failure) {
      toast.error(toApiError(failure).message);
    }
  };

  const { destinations, getById } = useDestinations();
  const minDays = getMinimumTripDays((scenario.destinationIds || trip.destinationIds || []).length);
  const chosenPlaces = scenario.destinationIds || [];
  const placeOptions = [
    { value: "", label: chosenPlaces.length >= TRIP_LIMITS.maxDestinations ? "Most places chosen" : "Add a place…" },
    ...destinations.filter((place) => !chosenPlaces.includes(place.id)).map((place) => ({ value: place.id, label: place.name })),
  ];
  const excluded = new Set(scenario.excluded);

  const toggleActivity = (key, included) => {
    update({
      excluded: included
        ? scenario.excluded.filter((item) => item !== key)
        : [...scenario.excluded, key],
    });
  };

  const activityList = useMemo(
    () =>
      result
        ? result.activityList.map((item) => ({
            ...item,
            slotLabel: SLOT_LABELS[item.slot] || item.slot,
          }))
        : listTripActivities(trip),
    [result, trip]
  );

  const budgetAfter = Number(scenario.budgetTotal) || 0;
  const remainingDelta = hasFigures ? describeDelta(view.deltas.remaining, true) : null;
  const totalDelta = hasFigures ? describeDelta(view.deltas.total) : null;

  return (
    <>
      <div className="alert alert--info" role="note">
        <FiInfo className="alert__icon" size={18} aria-hidden="true" />
        <span>{WHAT_IF_DISCLAIMER}</span>
      </div>

      {/* Live summary: stays at the top so the effect is visible on small screens too */}
      <div className="budget-summary whatif__summary" aria-live="polite">
        <div className="budget-summary__item budget-summary__item--highlight">
          <span className="budget-summary__label">{t("Simulated total")}</span>
          <span className="budget-summary__value">
            {hasFigures ? formatCurrency(view.after.total) : "—"}
          </span>
          {hasFigures && <span className={totalDelta.className}>{totalDelta.text}</span>}
        </div>
        {hasFigures && view.scores && (
          <div className="budget-summary__item">
            <span className="budget-summary__label">{t("Fit for your needs")}</span>
            <span className="budget-summary__value">{fitLabel(view.scores.after.classification).text}</span>
            {changed && <span className="delta">{describeFitChange(view.scores.before, view.scores.after)}</span>}
          </div>
        )}
        <div className="budget-summary__item">
          <span className="budget-summary__label">{t("Simulated budget")}</span>
          <span className="budget-summary__value">
            {hasFigures ? formatCurrency(budgetAfter) : "—"}
          </span>
        </div>
        <div className="budget-summary__item">
          <span className="budget-summary__label">
            {hasFigures && view.after.isOverBudget ? "Over budget by" : "Remaining"}
          </span>
          <span className="budget-summary__value">
            {hasFigures
              ? formatCurrency(view.after.isOverBudget ? view.after.overBy : view.after.remaining)
              : "—"}
          </span>
          {hasFigures && <span className={remainingDelta.className}>{remainingDelta.text}</span>}
        </div>
      </div>

      <div className="whatif__layout">
        {/* ---------- Controls ---------- */}
        <div className="whatif__controls">
          <section aria-labelledby="whatif-money">
            <h3 id="whatif-money" className="whatif__group-title">{t("Budget and travelers")}</h3>

            <div className="flex flex-col gap-4">
              <Input
                label={t("Total budget (NPR)")}
                name="whatIfBudget"
                inputMode="numeric"
                autoComplete="off"
                maxLength={String(TRIP_LIMITS.maxBudget).length}
                value={scenario.budgetTotal}
                onChange={(event) => update({ budgetTotal: event.target.value.replace(/\D/g, "") })}
                error={fieldErrors.budgetTotal}
                hint={
                  scenario.budgetTotal
                    ? `Currently ${formatCurrency(trip.budget?.total)}.`
                    : undefined
                }
              />

              <div>
                <Counter
                  id="whatif-adults"
                  label={t("Adults")}
                  value={scenario.adults}
                  min={TRIP_LIMITS.minAdults}
                  max={TRIP_LIMITS.maxAdults}
                  onChange={(value) => update({ adults: value })}
                />
                <Counter
                  id="whatif-children"
                  label={t("Children")}
                  hint={`Counted at ${Math.round(CHILD_FACTOR * 100)}% of the adult cost.`}
                  value={scenario.children}
                  min={0}
                  max={TRIP_LIMITS.maxChildren}
                  onChange={(value) => update({ children: value })}
                />
              </div>
            </div>
          </section>

          <section aria-labelledby="whatif-when">
            <h3 id="whatif-when" className="whatif__group-title">{t("Dates and places")}</h3>
            <div className="flex flex-col gap-4">
              <Input
                label={t("Departure date")}
                name="whatIfDeparture"
                type="date"
                value={scenario.departureDate}
                onChange={(event) => update({ departureDate: event.target.value })}
                error={fieldErrors.departureDate}
                hint={t("A new date keeps the costs and checks season and risk again.")}
              />
              <div>
                <p className="form-label">{t("Places")}</p>
                <ul className="whatif__places">
                  {chosenPlaces.map((id) => (
                    <li key={id}>
                      <span>{getById(id)?.name || id.replace(/-/g, " ")}</span>
                      <button
                        type="button"
                        className="whatif__remove"
                        aria-label={`Remove ${getById(id)?.name || id}`}
                        disabled={chosenPlaces.length <= 1}
                        onClick={() => update({ destinationIds: chosenPlaces.filter((item) => item !== id) })}
                      >
                        <FiX aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
                <Select
                  label={t("Add a place")}
                  name="whatIfAddPlace"
                  options={placeOptions}
                  value=""
                  disabled={chosenPlaces.length >= TRIP_LIMITS.maxDestinations}
                  onChange={(event) => event.target.value && update({ destinationIds: [...chosenPlaces, event.target.value] })}
                  error={fieldErrors.destinationIds}
                  hint={t("Changing places re-plans the itinerary.")}
                />
              </div>
            </div>
          </section>

          <section aria-labelledby="whatif-length">
            <h3 id="whatif-length" className="whatif__group-title">{t("Trip length")}</h3>
            <Counter
              id="whatif-days"
              label={t("Days")}
              hint={t("Changing this re-plans the itinerary.")}
              value={scenario.days}
              min={minDays}
              max={TRIP_LIMITS.maxDays}
              onChange={(value) => update({ days: value })}
            />
            {fieldErrors.days && (
              <p className="form-error">{fieldErrors.days}</p>
            )}
          </section>

          <section aria-labelledby="whatif-prefs">
            <h3 id="whatif-prefs" className="whatif__group-title">{t("Travel preferences")}</h3>

            <div className="flex flex-col gap-4">
              <Select
                label={t("Accommodation")}
                name="whatIfAccommodation"
                options={toOptions(ACCOMMODATION_OPTIONS)}
                value={scenario.accommodation}
                onChange={(event) => update({ accommodation: event.target.value })}
              />
              <Select
                label={t("Transport between cities")}
                name="whatIfTransport"
                options={toOptions(TRANSPORT_OPTIONS)}
                value={scenario.transport}
                onChange={(event) => update({ transport: event.target.value })}
              />
              <Select
                label={t("Activity intensity")}
                name="whatIfIntensity"
                options={toOptions(INTENSITY_OPTIONS)}
                value={scenario.intensity}
                onChange={(event) => update({ intensity: event.target.value })}
                hint={t("Changing this re-plans the itinerary.")}
              />
              <Select
                label={t("Travel pace")}
                name="whatIfPace"
                options={toOptions(PACE_OPTIONS)}
                value={scenario.pace}
                onChange={(event) => update({ pace: event.target.value })}
                hint={t("Changing this re-plans the itinerary.")}
              />
            </div>
          </section>

          <fieldset className="fieldset">
            <legend className="whatif__group-title">{t("Activities in this plan")}</legend>
            <p className="wizard__section-text">
              Untick an activity to see what skipping it would change.
              {scenario.excluded.length > 0 && ` ${scenario.excluded.length} unticked.`}
            </p>

            {activityList.length === 0 ? (
              <p className="results-note">{t("This plan has no activities.")}</p>
            ) : (
              <ul className="activity-check">
                {activityList.map((item, index) => {
                  const included = !excluded.has(item.key);

                  return (
                    <li key={`${item.key}-${index}`}>
                      <label
                        className={classNames("activity-check__row", !included && "is-skipped")}
                      >
                        <input
                          type="checkbox"
                          checked={included}
                          onChange={() => toggleActivity(item.key, !included)}
                        />
                        <span className="activity-check__text">
                          <span className="activity-check__name">{item.name}</span>
                          <span className="activity-check__meta">
                            Day {item.dayNumber}, {item.slotLabel.toLowerCase()} ·{" "}
                            {item.costPerPerson === 0
                              ? "Free"
                              : `${formatCurrency(item.costPerPerson)} per person`}
                          </span>
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </fieldset>
        </div>

        {/* ---------- Results ---------- */}
        <div className="whatif__results">
          {requestError && (
            <div className="alert alert--danger" role="alert">
              <FiAlertTriangle className="alert__icon" size={18} aria-hidden="true" />
              <span>
                {requestError.message}{" "}
                <Button variant="ghost" size="sm" onClick={reload}>{t("Try again")}</Button>
              </span>
            </div>
          )}

          {hasFieldErrors ? (
            <p className="results-note">{t("Enter valid values to see the simulation.")}</p>
          ) : !hasFigures ? (
            !requestError && (
              <p className="results-note" role="status">{t("Calculating the simulation...")}</p>
            )
          ) : (
            <>
              {view.warnings.map((warning) => (
                <div key={warning} className="alert alert--warning" role="status">
                  <FiAlertTriangle className="alert__icon" size={18} aria-hidden="true" />
                  <span>{warning}</span>
                </div>
              ))}

              {!changed && (
                <p className="results-note">{t("Change a value on the left to see how it affects the estimate.")}</p>
              )}

              {updating && (
                <p className="results-note" role="status">{t("Updating...")}</p>
              )}

              <div>
                <h3 className="whatif__group-title">{t("Estimated expenses")}</h3>
                <div className="table-wrapper">
                  <table className="table compare-table">
                    <caption className="sr-only">{t("Current and simulated costs, in Nepali rupees")}</caption>
                    <thead>
                      <tr>
                        <th scope="col">{t("Item")}</th>
                        <th scope="col">{t("Current")}</th>
                        <th scope="col">{t("Simulated")}</th>
                        <th scope="col">{t("Change")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {COST_ROWS.filter(
                        (row) => !row.optional || (view.before[row.key] || 0) > 0 || (view.after[row.key] || 0) > 0
                      ).map((row) => {
                        const delta = describeDelta(view.deltas[row.key]);
                        return (
                          <tr key={row.key} className={row.strong ? "compare-table__strong" : undefined}>
                            <th scope="row">{t(row.label)}</th>
                            <td>{formatCurrency(view.before[row.key])}</td>
                            <td>{formatCurrency(view.after[row.key])}</td>
                            <td className={delta.className}>{delta.text}</td>
                          </tr>
                        );
                      })}
                      <tr>
                        <th scope="row">{t("Your budget")}</th>
                        <td>{formatCurrency(trip.budget?.total)}</td>
                        <td>{formatCurrency(budgetAfter)}</td>
                        <td className={describeDelta(budgetAfter - (trip.budget?.total || 0), true).className}>
                          {describeDelta(budgetAfter - (trip.budget?.total || 0), true).text}
                        </td>
                      </tr>
                      <tr className="compare-table__strong">
                        <th scope="row">{t("Remaining budget")}</th>
                        <td>{describeRemaining(view.before.remaining)}</td>
                        <td>{describeRemaining(view.after.remaining)}</td>
                        <td className={remainingDelta.className}>{remainingDelta.text}</td>
                      </tr>
                      <tr>
                        <th scope="row">{t("Cost per person")}</th>
                        <td>{formatCurrency(view.before.perPerson)}</td>
                        <td>{formatCurrency(view.after.perPerson)}</td>
                        <td className={describeDelta(view.deltas.perPerson).className}>
                          {describeDelta(view.deltas.perPerson).text}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div className="meter">
                  <div className="meter__header">
                    <span>{t("Simulated budget used")}</span>
                    <span>
                      {view.after.usedPercent}%{view.after.isOverBudget && " (over budget)"}
                    </span>
                  </div>
                  <div
                    className="meter__track"
                    role="progressbar"
                    aria-label={t("Share of the simulated budget used")}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.min(view.after.usedPercent, 100)}
                  >
                    <span
                      className={classNames(
                        "meter__fill",
                        view.after.isOverBudget
                          ? "meter__fill--over"
                          : view.after.usedPercent >= 90
                            ? "meter__fill--warn"
                            : ""
                      )}
                      style={{ width: `${Math.min(view.after.usedPercent, 100)}%` }}
                    />
                  </div>
                </div>
              </div>

              <div>
                <h3 className="whatif__group-title">{t("Risk and travel emissions")}</h3>
                {view.risk && (
                  <dl className="info-list">
                    <div className="info-list__row">
                      <dt>{t("Risk")}</dt>
                      <dd>
                        {view.risk.before.riskClass === view.risk.after.riskClass
                          ? riskLabel(view.risk.after.riskClass).text
                          : `${riskLabel(view.risk.before.riskClass).text} → ${riskLabel(view.risk.after.riskClass).text}`}
                      </dd>
                    </div>
                    {view.risk.newProblems.map((item) => (
                      <div key={`new-${item.code}-${item.destinationId}`} className="info-list__row">
                        <dt>{t("New problem")}</dt>
                        <dd>{item.message}</dd>
                      </div>
                    ))}
                    {view.risk.resolvedProblems.map((item) => (
                      <div key={`gone-${item.code}-${item.destinationId}`} className="info-list__row">
                        <dt>{t("No longer a problem")}</dt>
                        <dd>{item.message}</dd>
                      </div>
                    ))}
                    {view.emissions && (
                      <div className="info-list__row">
                        <dt>Travel emissions (indicative)</dt>
                        <dd>
                          {view.emissions.before === view.emissions.after
                            ? `${view.emissions.after} kg CO2e`
                            : `${view.emissions.before} → ${view.emissions.after} kg CO2e`}
                        </dd>
                      </div>
                    )}
                  </dl>
                )}
                {view.emissions && <p className="results-note">{view.emissions.note}</p>}
              </div>

              <div>
                <h3 className="whatif__group-title">{t("Effect on the plan")}</h3>
                <dl className="info-list">
                  <div className="info-list__row">
                    <dt>{t("Trip length")}</dt>
                    <dd>
                      {view.counts.daysBefore === view.counts.daysAfter
                        ? `${view.counts.daysAfter} days`
                        : `${view.counts.daysBefore} → ${view.counts.daysAfter} days`}
                    </dd>
                  </div>
                  <div className="info-list__row">
                    <dt>{t("Activities planned")}</dt>
                    <dd>
                      {view.counts.activitiesBefore === view.counts.activitiesAfter
                        ? view.counts.activitiesAfter
                        : `${view.counts.activitiesBefore} → ${view.counts.activitiesAfter}`}
                    </dd>
                  </div>
                  <div className="info-list__row">
                    <dt>{t("Activities available at this intensity")}</dt>
                    <dd>
                      {view.counts.availableAfter.total} ({view.counts.availableAfter.matching} match
                      your interests)
                    </dd>
                  </div>
                </dl>

                <details className="whatif__outline">
                  <summary>
                    Simulated day-by-day outline ({view.counts.daysAfter}{" "}
                    {view.counts.daysAfter === 1 ? "day" : "days"})
                  </summary>
                  <ol>
                    {view.simulated.days.map((day) => (
                      <li key={day.id || day.dayNumber}>
                        <strong>
                          Day {day.dayNumber}: {t(day.title)}
                        </strong>
                        <span>
                          {getDayActivities(day).length}{" "}
                          {getDayActivities(day).length === 1 ? "activity" : "activities"} ·{" "}
                          {formatCurrency(getDayCosts(view.simulated, day).total)} for the day
                        </span>
                      </li>
                    ))}
                  </ol>
                </details>
              </div>
            </>
          )}
        </div>
      </div>

      <div className="form-actions">
        <Button
          variant="ghost"
          leftIcon={<FiRotateCcw />}
          onClick={() => setScenario(initial)}
          disabled={!changed}
        >{t("Reset changes")}</Button>
        <Button
          leftIcon={<FiCopy />}
          onClick={() => setConfirmOpen(true)}
          disabled={!changed || hasFieldErrors || !hasFigures || loading}
        >{t("Save as a new trip")}</Button>
        <ConfirmDialog
          isOpen={confirmOpen}
          variant="warning"
          icon={<FiCopy />}
          title={t("Save this simulation as a new trip?")}
          message={t("A separate trip will be created with these changes. Your original trip stays exactly as it is.")}
          confirmLabel={t("Create new trip")}
          onConfirm={handleCreateTrip}
          onCancel={() => setConfirmOpen(false)}
        />
        <Button variant="secondary" leftIcon={<FiX />} onClick={onClose}>{t("Close simulator")}</Button>
      </div>
    </>
  );
}

/**
 * What-if simulator card for the results page. Collapsed until opened, so
 * the long page stays manageable. Closing discards the scenario.
 * The parent gives it a key that changes when the trip is edited, so it
 * never works from outdated figures.
 */
export default function WhatIfSimulator({ trip }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);

  return (
    <Card
      title={t("What-if simulator")}
      headingLevel="h2"
      actions={<Badge variant="info">{t("Simulated estimates")}</Badge>}
    >
      {open ? (
        <SimulatorBody trip={trip} onClose={() => setOpen(false)} />
      ) : (
        <>
          <p className="results-note">{t("See how a different budget, trip length, group size, preferences or activities would change the cost. Your saved trip is not changed.")}</p>
          <Button leftIcon={<FiSliders />} onClick={() => setOpen(true)}>{t("Start simulating")}</Button>
        </>
      )}
    </Card>
  );
}