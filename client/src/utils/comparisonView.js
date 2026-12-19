// Turns the server's comparison (POST /api/trips/compare) into the table the
// screen shows: groups of rows, each with a text for trip A and trip B.
// The server decides the numbers, the "better" marks and the summary
// sentences; this file only formats them.

import {
  ACCOMMODATION_OPTIONS,
  TRANSPORT_OPTIONS,
  getOptionLabel,
} from "../data/tripOptions";
import { fitLabel } from "./fitLabels";
import { formatCurrency } from "./formatCurrency";
import { formatDateRange } from "./formatDate";
import { formatTravelTime } from "./routeUtils";

const TIER_LABELS = { budget: "Budget", standard: "Standard", premium: "Premium" };

const pluralDays = (count) => `${count} ${count === 1 ? "day" : "days"}`;

const optionText = (options, id) => (id ? getOptionLabel(options, id) : "—");

const describeRemaining = (costs) =>
  costs.isOverBudget ? `Over by ${formatCurrency(costs.overBy)}` : formatCurrency(costs.remaining);

function describeTravelers(trip) {
  const adults = trip?.travelers?.adults || 0;
  const children = trip?.travelers?.children || 0;
  const count = adults + children;

  return children > 0
    ? `${count} (${adults} ${adults === 1 ? "adult" : "adults"}, ${children} ${
        children === 1 ? "child" : "children"
      })`
    : `${count} ${count === 1 ? "adult" : "adults"}`;
}

/**
 * comparison  the server's answer: { a, b, better, insights, ... }
 * tripA/tripB the two trip summaries from the list (for the traveller counts)
 *
 * Returns [{ title, rows: [{ key, label, a, b, better, tag }] }]
 * better is "a", "b" or null; tag is "Lower" or "Higher".
 */
export function buildComparisonGroups(comparison, tripA, tripB) {
  const { a, b, better } = comparison;

  const row = (key, label, valueA, valueB, winner = null, tag = "") => ({
    key,
    label,
    a: valueA,
    b: valueB,
    better: winner,
    tag: winner ? tag : "",
  });

  // Cost rows the server judges (lower is better). `better` has the same keys.
  const money = (key, label, pick, judged = true) =>
    row(key, label, formatCurrency(pick(a)), formatCurrency(pick(b)), judged ? better[key] ?? null : null, "Lower");

  const budgetOf = (metrics) => metrics.costs.total + metrics.costs.remaining;

  return [
    {
      title: "Overview",
      rows: [
        row(
          "destinations",
          "Major destinations",
          a.destinations.join(" → ") || "—",
          b.destinations.join(" → ") || "—"
        ),
        row(
          "dates",
          "Travel dates",
          formatDateRange(a.departureDate, a.returnDate),
          formatDateRange(b.departureDate, b.returnDate)
        ),
        row("duration", "Trip duration", pluralDays(a.duration), pluralDays(b.duration)),
        row("travelers", "Travelers", describeTravelers(tripA), describeTravelers(tripB)),
      ],
    },
    {
      title: "Cost",
      rows: [
        money("total", "Total estimated cost", (m) => m.costs.total),
        money("perPerson", "Cost per person", (m) => m.costs.perPerson),
        money("transport", "Transportation", (m) => m.costs.transport),
        money("accommodation", "Accommodation", (m) => m.costs.accommodation),
        money("food", "Food", (m) => m.costs.food),
        money("activities", "Activities", (m) => m.costs.activities),
        money("parkFees", "Park entry fees", (m) => m.costs.parkFees || 0, false),
        money("misc", "Miscellaneous", (m) => m.costs.misc, false),
        money("budget", "Your budget", budgetOf, false),
        row(
          "remaining",
          "Remaining budget",
          describeRemaining(a.costs),
          describeRemaining(b.costs),
          better.remaining ?? null,
          "Higher"
        ),
      ],
    },
    ...(a.fit && b.fit
      ? [
          {
            title: "Fit for your needs",
            rows: [
              row(
                "fit",
                "How well it fits",
                fitLabel(a.fit.classification).text,
                fitLabel(b.fit.classification).text,
                comparison.betterFit ?? null,
                "Better fit"
              ),
              row(
                "fitProblems",
                "Problems found",
                a.fit.violations.length === 0 ? "None" : a.fit.violations.map((item) => item.message).join(" "),
                b.fit.violations.length === 0 ? "None" : b.fit.violations.map((item) => item.message).join(" ")
              ),
            ],
          },
        ]
      : []),
    {
      title: "Plan",
      rows: [
        row("activityCount", "Activities planned", String(a.activityCount), String(b.activityCount)),
        row("perDay", "Activities per day", String(a.activitiesPerDay), String(b.activitiesPerDay)),
        row("pace", "Travel intensity", a.paceLabel, b.paceLabel),
        row("hardest", "Hardest activity", a.hardest || "Not rated", b.hardest || "Not rated"),
        row(
          "travelTime",
          "Travel time between cities",
          formatTravelTime(a.travelHours),
          formatTravelTime(b.travelHours)
        ),
        row(
          "stay",
          "Accommodation type",
          optionText(ACCOMMODATION_OPTIONS, a.accommodation),
          optionText(ACCOMMODATION_OPTIONS, b.accommodation)
        ),
        row(
          "transportType",
          "Transport",
          optionText(TRANSPORT_OPTIONS, a.transport),
          optionText(TRANSPORT_OPTIONS, b.transport)
        ),
        row(
          "level",
          "Budget level",
          TIER_LABELS[a.budgetCategory] || "—",
          TIER_LABELS[b.budgetCategory] || "—"
        ),
      ],
    },
  ];
}