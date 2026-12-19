import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { FiCopy, FiPlus, FiTrash2 } from "react-icons/fi";

import Badge from "../ui/Badge";
import Button from "../ui/Button";
import Card from "../ui/Card";
import ConfirmDialog from "../common/ConfirmDialog";
import Input from "../ui/Input";
import Select from "../ui/Select";
import { ACCOMMODATION_OPTIONS, PACE_OPTIONS, TRANSPORT_OPTIONS } from "../../data/tripOptions";
import { refreshTrips } from "../../hooks/useTrips";
import { toApiError } from "../../services/api";
import { simulateBoardRequest } from "../../services/planningApi";
import { saveSimulationRequest } from "../../services/tripsApi";
import { tripPath } from "../../data/dashboardData";
import { fitLabel, riskLabel } from "../../utils/fitLabels";
import { formatCurrency } from "../../utils/formatCurrency";
import { getScenarioDefaults } from "../../utils/whatIfUtils";
import useT from "../../hooks/useT";

const MAX_SCENARIOS = 4;
const toOptions = (list) => list.map((item) => ({ value: item.id, label: item.label }));

const blank = (trip, index) => {
  const base = getScenarioDefaults(trip);
  return {
    name: `Scenario ${index + 1}`,
    departureDate: base.departureDate,
    budgetTotal: String(base.budgetTotal),
    days: String(base.days),
    accommodation: base.accommodation,
    transport: base.transport,
    pace: base.pace,
  };
};

/** Only what differs from the trip is sent; the server keeps everything else as it is. */
function toRequest(trip, scenario) {
  const base = getScenarioDefaults(trip);
  const body = { name: scenario.name.trim() || undefined };
  if (scenario.departureDate !== base.departureDate) body.departureDate = scenario.departureDate;
  if (Number(scenario.budgetTotal) !== base.budgetTotal) body.budgetTotal = Number(scenario.budgetTotal);
  if (Number(scenario.days) !== base.days) body.days = Number(scenario.days);
  for (const key of ["accommodation", "transport", "pace"]) if (scenario[key] !== base[key]) body[key] = scenario[key];
  return body;
}

/**
 * Up to 4 what-if scenarios side by side, run together on the server. Nothing is
 * saved until you choose "Save as new trip" on a row, and the original trip never changes.
 */
export default function ScenarioBoard({ trip }) {
  const { t } = useT();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [scenarios, setScenarios] = useState(() => [blank(trip, 0), blank(trip, 1)]);
  const [board, setBoard] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(null); // the row being confirmed

  const change = (index, changes) => setScenarios((list) => list.map((item, position) => (position === index ? { ...item, ...changes } : item)));

  const compare = async () => {
    setBusy(true);
    setError("");
    try {
      setBoard(await simulateBoardRequest(trip.id, scenarios.map((scenario) => toRequest(trip, scenario))));
    } catch (failure) {
      setError(toApiError(failure).message);
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    const row = saving;
    setSaving(null);
    try {
      const created = await saveSimulationRequest(trip.id, row.scenario);
      refreshTrips();
      toast.success(t("New trip created from your scenario."));
      navigate(tripPath(created.id));
    } catch (failure) {
      toast.error(toApiError(failure).message);
    }
  };

  const rows = board ? [board.current, ...board.rows] : [];

  return (
    <Card title={t("Compare scenarios")} headingLevel="h2" actions={<Badge variant="info">{t("Simulated estimates")}</Badge>}>
      {!open ? (
        <>
          <p className="results-note">Try up to {MAX_SCENARIOS} different plans side by side: dates, budget, length, stay, transport and pace. Your saved trip is not changed.</p>
          <Button onClick={() => setOpen(true)}>{t("Compare scenarios")}</Button>
        </>
      ) : (
        <>
          <div className="board__scenarios">
            {scenarios.map((scenario, index) => (
              <fieldset key={index} className="board__scenario">
                <legend className="sr-only">Scenario {index + 1}</legend>
                <Input label={t("Name")} name={`board-name-${index}`} maxLength={40} value={scenario.name} onChange={(event) => change(index, { name: event.target.value })} />
                <Input label={t("Departure date")} name={`board-date-${index}`} type="date" value={scenario.departureDate} onChange={(event) => change(index, { departureDate: event.target.value })} />
                <Input label={t("Budget (NPR)")} name={`board-budget-${index}`} inputMode="numeric" value={scenario.budgetTotal} onChange={(event) => change(index, { budgetTotal: event.target.value.replace(/\D/g, "") })} />
                <Input label={t("Days")} name={`board-days-${index}`} inputMode="numeric" value={scenario.days} onChange={(event) => change(index, { days: event.target.value.replace(/\D/g, "") })} />
                <Select label={t("Accommodation")} name={`board-stay-${index}`} options={toOptions(ACCOMMODATION_OPTIONS)} value={scenario.accommodation} onChange={(event) => change(index, { accommodation: event.target.value })} />
                <Select label={t("Transport")} name={`board-transport-${index}`} options={toOptions(TRANSPORT_OPTIONS)} value={scenario.transport} onChange={(event) => change(index, { transport: event.target.value })} />
                <Select label={t("Pace")} name={`board-pace-${index}`} options={toOptions(PACE_OPTIONS)} value={scenario.pace} onChange={(event) => change(index, { pace: event.target.value })} />
                {scenarios.length > 1 && (
                  <Button variant="ghost" size="sm" leftIcon={<FiTrash2 />} onClick={() => setScenarios((list) => list.filter((_, position) => position !== index))}>{t("Remove")}</Button>
                )}
              </fieldset>
            ))}
          </div>

          <div className="form-actions">
            <Button variant="secondary" leftIcon={<FiPlus />} disabled={scenarios.length >= MAX_SCENARIOS} onClick={() => setScenarios((list) => [...list, blank(trip, list.length)])}>{t("Add a scenario")}</Button>
            <Button onClick={compare} disabled={busy}>
              {busy ? "Comparing…" : "Compare"}
            </Button>
            <Button variant="ghost" onClick={() => setOpen(false)}>{t("Close")}</Button>
          </div>

          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}

          {board && (
            <div className="table-wrapper">
              <table className="table compare-table">
                <caption className="sr-only">{t("Scenarios compared with the current plan")}</caption>
                <thead>
                  <tr>
                    <th scope="col">{t("Scenario")}</th>
                    <th scope="col">{t("Estimated total")}</th>
                    <th scope="col">{t("Budget left")}</th>
                    <th scope="col">{t("Fit")}</th>
                    <th scope="col">{t("Risk")}</th>
                    <th scope="col">Travel CO2e (indicative)</th>
                    <th scope="col">{t("Notes")}</th>
                    <th scope="col">
                      <span className="sr-only">{t("Action")}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, index) =>
                    row.valid ? (
                      <tr key={`${row.name}-${index}`}>
                        <th scope="row">{row.name}</th>
                        <td>{formatCurrency(row.total)}</td>
                        <td>{row.remaining >= 0 ? formatCurrency(row.remaining) : `Over by ${formatCurrency(-row.remaining)}`}</td>
                        <td>
                          <Badge variant={fitLabel(row.classification).variant}>{fitLabel(row.classification).text}</Badge>
                        </td>
                        <td>
                          <Badge variant={riskLabel(row.riskClass).variant}>{riskLabel(row.riskClass).text}</Badge>
                        </td>
                        <td>{row.emissionsKg} kg</td>
                        <td>{[...row.reasons, ...row.newProblems, ...row.warnings].join(" ") || "—"}</td>
                        <td>
                          {index > 0 && row.changed && (
                            <Button variant="ghost" size="sm" leftIcon={<FiCopy />} onClick={() => setSaving(row)}>{t("Save as new trip")}</Button>
                          )}
                        </td>
                      </tr>
                    ) : (
                      <tr key={`${row.name}-${index}`}>
                        <th scope="row">{row.name}</th>
                        <td colSpan={7}>Not valid: {Object.values(row.errors).join(" ")}</td>
                      </tr>
                    )
                  )}
                </tbody>
              </table>
              <p className="results-note">{board.disclaimer} Emissions are an indicative estimate of travel between places only.</p>
            </div>
          )}

          <ConfirmDialog
            isOpen={Boolean(saving)}
            variant="warning"
            icon={<FiCopy />}
            title={t("Save this scenario as a new trip?")}
            message={t("A separate trip will be created with these changes. Your original trip stays exactly as it is.")}
            confirmLabel={t("Create new trip")}
            onConfirm={save}
            onCancel={() => setSaving(null)}
          />
        </>
      )}
    </Card>
  );
}
