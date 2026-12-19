// Module 11: how green is this trip? The numbers come from the same indicative
// travel-emission estimate the what-if simulator uses (services/planner/environment.js):
// travel between places only, with UK factors as a stand-in. It is NOT a carbon footprint.
// The estimate is repeated for each way of getting around, so the traveller can see the
// difference. No scores, grades or offsets.

import { estimateEmissions } from "./planner/environment.js";
import { loadCatalog } from "./planner/catalogLoader.js";
import { findTripFor } from "./tripStore.service.js";

export const MODES = Object.freeze(["tourist-bus", "private-car", "flight"]);
export const MIN_SAVING_KG = 1; // smaller differences are not worth mentioning
export const MIN_SAVING_PERCENT = 10;

/**
 * Tips from the numbers alone: for each other way of travelling that would emit
 * clearly less, how much it would save. Pure and testable.
 * options: [{ mode, kgCO2e }], current: mode id
 */
export function buildTips(current, options) {
  const now = options.find((option) => option.mode === current);
  if (!now || now.kgCO2e <= 0) return [];

  return options
    .filter((option) => option.mode !== current)
    .map((option) => ({ mode: option.mode, savesKg: Math.round((now.kgCO2e - option.kgCO2e) * 10) / 10 }))
    .filter((tip) => tip.savesKg >= MIN_SAVING_KG && (tip.savesKg / now.kgCO2e) * 100 >= MIN_SAVING_PERCENT)
    .sort((a, b) => b.savesKg - a.savesKg)
    .map((tip) => ({ type: "switch", mode: tip.mode, savesKg: tip.savesKg, percent: Math.round((tip.savesKg / now.kgCO2e) * 100) }));
}

export async function getTripSustainability(userId, tripId) {
  const trip = (await findTripFor(userId, tripId, "view")).toObject();
  const catalog = await loadCatalog();

  const current = trip.preferences?.transport || "tourist-bus";
  const options = MODES.map((mode) => {
    const result = estimateEmissions(catalog, { ...trip, preferences: { ...trip.preferences, transport: mode } });
    return { mode, kgCO2e: result.kgCO2e, perPerson: result.perPerson };
  });

  const base = estimateEmissions(catalog, trip);
  return {
    current: { mode: current, kgCO2e: base.kgCO2e, perPerson: base.perPerson },
    options,
    tips: buildTips(current, options),
    legs: base.legs,
    note: base.note,
  };
}
