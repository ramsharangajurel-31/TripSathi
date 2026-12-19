// Is this trip ready to go? A checklist of readiness items, each with a status
// and a reason, and one overall status. Pure: no database, network or AI, so
// it is easy to test. The service gathers the facts; this file only judges them.
//
// There is NO 0-100 number: travellers see a status and the reasons.
//
// Statuses of one item:
//   ready      nothing to do
//   todo       something is left to do
//   attention  a real problem to look at before leaving
//   info       we cannot tell (for example, no forecast yet); never counts
//
// Overall: "ready" (every item ready), "almost" (no attention, a few todo),
// "not-ready" (any attention, or more than ALMOST_MAX_TODO todo), "over"
// (the trip has ended).

import { diffInDays } from "./planner/dates.js";

// ---------- Rules: every threshold is here ----------
export const READINESS_RULES = Object.freeze({
  ALMOST_MAX_TODO: 2, // up to this many "todo" items still counts as "almost ready"
  PACKING_URGENT_DAYS: 3, // open packing items this close to leaving need attention
  NEAR_BUDGET_PERCENT: 90, // spending at or above this percent of the budget is a todo
  RISKY_CLASSES: ["high", "severe"], // risk classes that need attention
  PERMIT_ITEM_IDS: ["trek-permits", "wild-park-permit"], // packing-list items that are permits
});

/** Things the traveller can confirm themselves. We do not check them. */
export const CONFIRMATIONS = Object.freeze([
  { key: "transport", label: "Transport is arranged (tickets or a ride)" },
  { key: "stay", label: "Places to stay are arranged" },
  { key: "documents", label: "ID, and a visa if you need one, are ready" },
  { key: "insurance", label: "Travel and health insurance is sorted" },
]);
export const CONFIRMATION_KEYS = CONFIRMATIONS.map((entry) => entry.key);

export const READINESS_DISCLAIMER =
  "This is a checklist built from what you have in TripSathi. Items you confirm yourself are not checked by us. It does not replace official advice, and TripSathi does not book anything.";

const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;
const entry = (key, label, status, reason) => ({ key, label, status, reason });

/**
 * input:
 *  trip         { departureDate, returnDate, budget: { total } }
 *  today        "YYYY-MM-DD"
 *  costs        { total }                 estimated cost of the plan
 *  feasibility  { classification, riskClass, permits: [{ name, destination }] }
 *  checklist    array of { id, done } or undefined when never opened
 *  expenses     array of { amount } or undefined
 *  confirmed    array of confirmation keys
 *  weather      null (not asked / unavailable) or { days: [{ date, rating }] }
 */
export function buildReadiness({ trip, today, costs, feasibility, checklist, expenses, confirmed = [], weather = null }) {
  const daysAway = diffInDays(today, trip.departureDate);

  if (trip.returnDate < today) {
    return { status: "over", summary: "This trip has ended.", counts: { ready: 0, todo: 0, attention: 0, info: 0 }, daysAway, items: [], disclaimer: READINESS_DISCLAIMER };
  }

  const items = [];

  // ----- Dates -----
  items.push(
    daysAway > 0
      ? entry("dates", "Dates", "ready", `You leave in ${plural(daysAway, "day")}.`)
      : entry("dates", "Dates", "ready", "Your trip is under way.")
  );

  // ----- Plan fit and risk -----
  if (feasibility) {
    const fit = feasibility.classification;
    items.push(
      fit === "infeasible"
        ? entry("plan-fit", "Plan fits your limits", "attention", "The plan breaks one of your limits. Open the fit details and change the plan.")
        : fit === "less-suitable"
          ? entry("plan-fit", "Plan fits your limits", "todo", "The plan is less suitable than it could be. Read the reasons in the fit details.")
          : entry("plan-fit", "Plan fits your limits", "ready", "The plan fits your budget, time and preferences.")
    );

    const risk = feasibility.riskClass;
    items.push(
      READINESS_RULES.RISKY_CLASSES.includes(risk)
        ? entry("risk", "Risks on the route", "attention", `The risk check rates this trip ${risk}. Read the risks before you go.`)
        : risk === "moderate"
          ? entry("risk", "Risks on the route", "todo", "The risk check rates this trip moderate. Read the risks before you go.")
          : entry("risk", "Risks on the route", "ready", "No major risks were found in our data. Conditions can still change.")
    );
  }

  // ----- Budget of the plan -----
  const budget = Number(trip.budget?.total) || 0;
  const estimate = Number(costs?.total) || 0;
  if (budget > 0 && costs) {
    items.push(
      estimate > budget
        ? entry("budget", "Plan cost against budget", "attention", "The estimated cost is above your budget.")
        : entry("budget", "Plan cost against budget", "ready", "The estimated cost is within your budget.")
    );
  }

  // ----- Packing list -----
  const opened = Array.isArray(checklist);
  const open = opened ? checklist.filter((item) => !item.done).length : 0;
  if (!opened) {
    items.push(entry("packing", "Packing list", "todo", "You have not opened your packing list yet."));
  } else if (open === 0) {
    items.push(entry("packing", "Packing list", "ready", "Everything on your list is ticked."));
  } else {
    const urgent = daysAway <= READINESS_RULES.PACKING_URGENT_DAYS;
    items.push(entry("packing", "Packing list", urgent ? "attention" : "todo", `${plural(open, "item")} still open out of ${checklist.length}.`));
  }

  // ----- Permits -----
  const permits = feasibility?.permits ?? [];
  if (permits.length === 0) {
    items.push(entry("permits", "Permits", "ready", "None listed in our data. Check current rules for your area."));
  } else {
    const permitItems = opened ? checklist.filter((item) => READINESS_RULES.PERMIT_ITEM_IDS.includes(item.id)) : [];
    const allDone = permitItems.length > 0 && permitItems.every((item) => item.done);
    items.push(
      allDone
        ? entry("permits", "Permits", "ready", "You have ticked your permit items. Check current rules before you go.")
        : entry("permits", "Permits", "todo", `${plural(permits.length, "permit")} may be needed: ${permits.map((permit) => permit.name).join(", ")}. Tick it on your packing list once you have it.`)
    );
  }

  // ----- Weather -----
  if (weather && Array.isArray(weather.days)) {
    const rated = weather.days.filter((day) => day.rating);
    const poor = rated.filter((day) => day.rating === "poor").length;
    items.push(
      rated.length === 0
        ? entry("weather", "Weather", "info", "No forecast yet. Forecasts cover about 16 days.")
        : poor > 0
          ? entry("weather", "Weather", "attention", `${plural(poor, "day")} with poor weather in the forecast. Open the weather check.`)
          : entry("weather", "Weather", "ready", `No poor days in the forecast (${plural(rated.length, "day")} checked).`)
    );
  } else {
    items.push(entry("weather", "Weather", "info", "Not checked. Open the weather check within 16 days of leaving."));
  }

  // ----- Spending (only once there is some) -----
  const spent = (expenses ?? []).reduce((sum, row) => sum + (Number(row.amount) || 0), 0);
  if (budget > 0 && spent > 0) {
    const percent = (spent * 100) / budget;
    items.push(
      percent > 100
        ? entry("spending", "Spending so far", "attention", "You have spent more than your budget.")
        : percent >= READINESS_RULES.NEAR_BUDGET_PERCENT
          ? entry("spending", "Spending so far", "todo", `You have spent ${Math.round(percent)}% of your budget.`)
          : entry("spending", "Spending so far", "ready", `You have spent ${Math.round(percent)}% of your budget.`)
    );
  }

  // ----- Things the traveller confirms (not verified) -----
  const confirmedSet = new Set(confirmed);
  for (const confirmation of CONFIRMATIONS) {
    items.push(
      confirmedSet.has(confirmation.key)
        ? { ...entry(`confirm-${confirmation.key}`, confirmation.label, "ready", "You confirmed this. We cannot check it."), self: true, confirmKey: confirmation.key }
        : { ...entry(`confirm-${confirmation.key}`, confirmation.label, "todo", "Not confirmed yet. Tick it when it is done."), self: true, confirmKey: confirmation.key }
    );
  }

  const counts = { ready: 0, todo: 0, attention: 0, info: 0 };
  for (const item of items) counts[item.status] += 1;

  let status = "ready";
  if (counts.attention > 0 || counts.todo > READINESS_RULES.ALMOST_MAX_TODO) status = "not-ready";
  else if (counts.todo > 0) status = "almost";

  const summary = {
    ready: "Everything we can check is ready.",
    almost: `Almost ready: ${plural(counts.todo, "thing")} left to do.`,
    "not-ready": counts.attention > 0
      ? `Not ready yet: ${plural(counts.attention, "item")} need attention and ${plural(counts.todo, "thing")} left to do.`
      : `Not ready yet: ${plural(counts.todo, "thing")} left to do.`,
  }[status];

  return { status, summary, counts, daysAway, items, disclaimer: READINESS_DISCLAIMER };
}
