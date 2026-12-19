import { useId, useState } from "react";
import { FiPlus, FiX } from "react-icons/fi";
import { toast } from "react-toastify";

import ErrorState from "../common/ErrorState";
import SkeletonLoader from "../common/SkeletonLoader";
import Button from "../ui/Button";
import Card from "../ui/Card";
import useExpenses, { EXPENSE_CATEGORIES } from "../../hooks/useExpenses";
import classNames from "../../utils/classNames";
import { formatCurrency } from "../../utils/formatCurrency";
import { formatDate, todayISO } from "../../utils/formatDate";
import useT from "../../hooks/useT";

// A new expense starts on today's date, kept inside the trip's dates.
const startDate = (trip) => {
  const today = todayISO();
  if (today < trip.departureDate) return trip.departureDate;
  if (today > trip.returnDate) return trip.returnDate;
  return today;
};

const labelOf = (key) => EXPENSE_CATEGORIES.find((category) => category.key === key)?.label ?? key;

/**
 * "What I spent": record real spending during the trip and compare it with
 * the plan. The estimates are the planner's estimates, not prices; the
 * totals are calculated by the server.
 */
export default function SpendingTracker({ trip }) {
  const { t } = useT();
  const { items, summary, status, error, saving, reload, add, remove } = useExpenses(trip.id);
  const base = useId();
  const [form, setForm] = useState(() => ({ date: startDate(trip), category: "food", amount: "", note: "" }));

  const change = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }));

  const handleAdd = async (event) => {
    event.preventDefault();
    const result = await add(form);
    if (result.ok) setForm((current) => ({ ...current, amount: "", note: "" }));
    else toast.error(result.error);
  };

  const handleRemove = async (id) => {
    const result = await remove(id);
    if (!result.ok) toast.error(result.error);
  };

  const percent = summary && summary.budget > 0 ? Math.round((summary.spent * 100) / summary.budget) : 0;
  const meterClass = summary?.isOverBudget ? "meter__fill--over" : percent >= 90 ? "meter__fill--warn" : "";
  const newest = [...items].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <Card title={t("What I spent")} headingLevel="h2" className="spending">
      {status === "loading" && <SkeletonLoader variant="block" height={180} />}

      {status === "error" && <ErrorState title={t("Could not load your spending")} message={error.message} onRetry={reload} />}

      {status === "ready" && summary && (
        <>
          <p className="spending__intro">{t("Write down what you really spend and see it next to the plan. The plan's figures are estimates.")}</p>

          <div className="spending__totals">
            <div>
              <span className="spending__label">{t("Spent so far")}</span>
              <strong className="spending__value">{formatCurrency(summary.spent)}</strong>
              <span className="spending__hint">{summary.perPerson > 0 ? `${formatCurrency(summary.perPerson)} per person` : " "}</span>
            </div>
            <div>
              <span className="spending__label">{summary.isOverBudget ? "Over budget by" : "Left of your budget"}</span>
              <strong className={classNames("spending__value", summary.isOverBudget && "is-over")}>
                {formatCurrency(summary.isOverBudget ? summary.overBy : summary.remaining)}
              </strong>
              <span className="spending__hint">Budget {formatCurrency(summary.budget)}</span>
            </div>
            <div>
              <span className="spending__label">{t("Plan's estimate")}</span>
              <strong className="spending__value">{formatCurrency(summary.estimate)}</strong>
              <span className="spending__hint">
                {summary.spent === 0
                  ? " "
                  : summary.differenceFromEstimate > 0
                    ? `${formatCurrency(summary.differenceFromEstimate)} above it`
                    : `${formatCurrency(-summary.differenceFromEstimate)} below it`}
              </span>
            </div>
          </div>

          <div className="meter">
            <div className="meter__header">
              <span>{t("Budget spent")}</span>
              <span>
                {percent}%{summary.isOverBudget && " (over budget)"}
              </span>
            </div>
            <div
              className="meter__track"
              role="progressbar"
              aria-label={t("Share of your budget spent")}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.min(percent, 100)}
            >
              <span className={classNames("meter__fill", meterClass)} style={{ width: `${Math.min(percent, 100)}%` }} />
            </div>
          </div>

          <table className="cost-table spending__table">
            <caption className="sr-only">{t("Spent and estimated, by category, in Nepali rupees")}</caption>
            <thead>
              <tr>
                <th scope="col">{t("Category")}</th>
                <th scope="col" className="spending__num">{t("Spent")}</th>
                <th scope="col" className="spending__num">{t("Estimate")}</th>
              </tr>
            </thead>
            <tbody>
              {summary.categories.map((category) => (
                <tr key={category.key}>
                  <th scope="row">{category.label}</th>
                  <td>{formatCurrency(category.spent)}</td>
                  <td className="spending__muted">{formatCurrency(category.estimate)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <form className="spending__form no-print" onSubmit={handleAdd} noValidate>
            <div>
              <label htmlFor={`${base}-date`}>{t("Date")}</label>
              <input id={`${base}-date`} className="form-control" type="date" name="date" value={form.date} onChange={change} required />
            </div>
            <div>
              <label htmlFor={`${base}-category`}>{t("Category")}</label>
              <select id={`${base}-category`} className="form-control" name="category" value={form.category} onChange={change}>
                {EXPENSE_CATEGORIES.map((category) => (
                  <option key={category.key} value={category.key}>
                    {category.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor={`${base}-amount`}>Amount (NPR)</label>
              <input
                id={`${base}-amount`}
                className="form-control"
                type="number"
                inputMode="numeric"
                min="1"
                step="1"
                name="amount"
                value={form.amount}
                onChange={change}
                placeholder={t("e.g. 450")}
              />
            </div>
            <div className="spending__note">
              <label htmlFor={`${base}-note`}>Note (optional)</label>
              <input id={`${base}-note`} className="form-control" type="text" name="note" maxLength={80} value={form.note} onChange={change} placeholder={t("Lunch, taxi, souvenir…")} />
            </div>
            <Button type="submit" leftIcon={<FiPlus />} disabled={!form.amount}>{t("Add")}</Button>
          </form>

          {saving && <p className="spending__hint" aria-live="polite">{t("Saving…")}</p>}

          {newest.length === 0 ? (
            <p className="spending__empty">{t("Nothing recorded yet.")}</p>
          ) : (
            <ul className="spending__list">
              {newest.map((entry) => (
                <li key={entry.id}>
                  <span className="spending__when">{formatDate(entry.date)}</span>
                  <span className="spending__what">
                    {labelOf(entry.category)}
                    {entry.note ? ` · ${entry.note}` : ""}
                  </span>
                  <span className="spending__amount">{formatCurrency(entry.amount)}</span>
                  <button
                    type="button"
                    className="checklist__remove no-print"
                    aria-label={`Remove ${formatCurrency(entry.amount)} ${labelOf(entry.category)} on ${formatDate(entry.date)}`}
                    onClick={() => handleRemove(entry.id)}
                  >
                    <FiX aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Card>
  );
}
