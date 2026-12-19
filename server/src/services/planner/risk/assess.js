// ==========================================================================
// TripSathi planner – trip risk and feasibility checks
//
// assessTrip(catalog, trip) judges a plan on: season, altitude and
// acclimatisation, hazards and closures from the destination's risk profile,
// and permits. Pure and deterministic: no database, network or AI.
//
// Each item: { code, destinationId, severity, hard, violation, message }
//   severity   info | moderate | high | severe
//   hard       makes the plan infeasible
//   violation  counts as a broken rule in the scoring (less suitable if soft)
// The trip's risk class is its worst item (low when there is none).
// ==========================================================================

import { ALTITUDE_RULES, RISK_CLASSES, RISK_DISCLAIMER, SEVERITY_ORDER } from "./constants.js";
import { describeMonths, monthOfDay, parseSeasonMonths } from "./seasons.js";

const rank = (severity) => SEVERITY_ORDER.indexOf(severity);

/** Days needed to reach `altitudeM` safely, by the rule of thumb in constants.js. 0 below the start altitude. */
export function acclimatisationDaysNeeded(altitudeM) {
  const rule = ALTITUDE_RULES;
  if (!Number.isFinite(altitudeM) || altitudeM < rule.startsAtM) return 0;
  const above = Math.max(0, altitudeM - rule.baselineM);
  return rule.baseDays + Math.ceil(above / rule.maxNightlyGainM) + Math.floor(above / rule.restDayPerM);
}

function daysByDestination(trip) {
  const map = new Map();
  for (const day of trip.days || []) {
    if (!day.destinationId) continue;
    if (!map.has(day.destinationId)) map.set(day.destinationId, []);
    map.get(day.destinationId).push(day);
  }
  return map;
}

export function assessTrip(catalog, trip) {
  const items = [];
  const permits = [];
  const betterMonths = {};
  const noProfile = [];

  const add = (item) => items.push({ hard: false, violation: false, ...item });
  const lastDay = (trip.days || [])[(trip.days || []).length - 1];

  for (const [slug, days] of daysByDestination(trip)) {
    const destination = catalog.getDestination(slug);
    if (!destination) continue;

    const name = destination.name;
    const profile = catalog.getRiskProfile?.(slug) ?? null;
    const months = new Set(days.map((day) => monthOfDay(trip, day)).filter(Boolean));

    // ----- Season -----
    const season = parseSeasonMonths(destination.bestSeason);
    if (season) {
      const outside = days.filter((day) => !season.has(monthOfDay(trip, day)));
      if (outside.length === days.length) {
        betterMonths[slug] = describeMonths(season);
        add({
          code: "OUT_OF_SEASON",
          destinationId: slug,
          severity: "moderate",
          violation: true,
          message: `${name} is usually best in ${destination.bestSeason}, and your dates fall outside that. Better months: ${describeMonths(season)}.`,
        });
      } else if (outside.length > 0) {
        add({
          code: "PART_OUT_OF_SEASON",
          destinationId: slug,
          severity: "info",
          message: `${outside.length} of your ${days.length} days in ${name} fall outside its usual best season (${destination.bestSeason}).`,
        });
      }
    }

    // ----- Altitude -----
    const needed = acclimatisationDaysNeeded(destination.altitudeM);
    if (needed > 0 && days.length < needed) {
      const extreme = destination.altitudeM >= ALTITUDE_RULES.extremeFromM && days.length * 2 < needed;
      const deficit = needed - days.length;
      add({
        code: extreme ? "EXTREME_ASCENT" : "ACCLIMATISATION",
        destinationId: slug,
        severity: extreme ? "severe" : deficit >= 2 ? "high" : "moderate",
        hard: extreme,
        violation: true,
        message: `${name} reaches ${destination.altitudeM} m. By common guidance a plan like this needs about ${needed} days there to acclimatise, and you have ${days.length}. Add ${deficit} ${deficit === 1 ? "day" : "days"} or choose a lower stop.`,
      });
    } else if (needed > 0) {
      add({
        code: "ALTITUDE_NOTE",
        destinationId: slug,
        severity: "info",
        message: `${name} reaches ${destination.altitudeM} m. Your ${days.length} days meet the planning guide of ${needed}; still watch for symptoms and do not ascend with them.`,
      });
    }

    // ----- Risk profile (hazards, closures, flights, permits) -----
    if (!profile) {
      if ((destination.altitudeM ?? 0) >= ALTITUDE_RULES.startsAtM) noProfile.push(name);
      continue;
    }

    const closed = (profile.closedMonths ?? []).filter((month) => months.has(month));
    if (closed.length > 0) {
      add({
        code: "CLOSED_IN_SEASON",
        destinationId: slug,
        severity: "severe",
        hard: true,
        violation: true,
        message: `${name} is marked as closed or unreachable in ${describeMonths(closed)}${profile.closedNote ? ` (${profile.closedNote})` : ""}.`,
      });
    }

    for (const hazard of profile.hazards ?? []) {
      const hit = (hazard.months ?? []).filter((month) => months.has(month));
      if (hit.length === 0) continue;
      add({
        code: `HAZARD_${String(hazard.type).toUpperCase().replace(/-/g, "_")}`,
        destinationId: slug,
        severity: hazard.severity,
        violation: rank(hazard.severity) >= rank("high"),
        message: `${name}, ${describeMonths(hit)}: ${hazard.note}`,
      });
    }

    if (profile.flightDependent && lastDay?.destinationId === slug) {
      add({
        code: "FLIGHT_NO_BUFFER",
        destinationId: slug,
        severity: "moderate",
        message: `${name} is usually reached by air, and flights are often delayed or cancelled by weather. Your trip ends there, with no spare day before you must be home.`,
      });
    }

    for (const permit of profile.permits ?? []) {
      permits.push({ destinationId: slug, destination: name, name: permit.name, restricted: Boolean(permit.restricted), note: permit.note ?? "" });
    }
  }

  const worst = items.reduce((max, item) => Math.max(max, item.hard ? rank("severe") : rank(item.severity)), 0);
  // SEVERITY_ORDER (info, moderate, high, severe) lines up with RISK_CLASSES (low, moderate, high, severe).
  const riskClass = RISK_CLASSES[Math.min(worst, RISK_CLASSES.length - 1)];

  const dataNotes = [RISK_DISCLAIMER];
  if (noProfile.length > 0) {
    dataNotes.unshift(`No risk profile exists yet for ${noProfile.join(", ")}; only season and altitude were checked.`);
  }

  return {
    riskClass,
    items,
    violations: items.filter((item) => item.violation).map((item) => ({ code: item.code, message: item.message, hard: item.hard })),
    permits,
    betterMonths,
    dataNotes,
  };
}
