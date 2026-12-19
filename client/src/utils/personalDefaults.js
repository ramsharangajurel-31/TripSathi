// Starts a new trip form from the traveller's saved preferences (8-A).
// Pure: it returns a new values object and never touches the input.
// Only valid, known choices are used, and only to fill blanks of a FRESH form:
// a restored draft, a ready-made trip or anything the traveller typed is never changed.

import { ACCOMMODATION_OPTIONS, INTENSITY_OPTIONS, PACE_OPTIONS, TRANSPORT_OPTIONS } from "../data/tripOptions";
import { BUDGET_TIERS, INTERESTS } from "../data/destinations";

const known = (options, id) => options.some((option) => option.id === id);

export function applySavedPreferences(values, saved) {
  if (!saved || typeof saved !== "object") return values;

  const next = { ...values, preferences: { ...values.preferences } };

  if (next.interests.length === 0 && Array.isArray(saved.interests)) {
    next.interests = saved.interests.filter((id, index, list) => INTERESTS.some((item) => item.id === id) && list.indexOf(id) === index);
  }
  if (BUDGET_TIERS.includes(saved.budgetCategory)) next.budgetCategory = saved.budgetCategory;

  if (known(ACCOMMODATION_OPTIONS, saved.accommodation)) next.preferences.accommodation = saved.accommodation;
  if (known(TRANSPORT_OPTIONS, saved.transport)) next.preferences.transport = saved.transport;
  if (known(INTENSITY_OPTIONS, saved.intensity)) next.preferences.intensity = saved.intensity;
  if (known(PACE_OPTIONS, saved.pace)) next.preferences.pace = saved.pace;

  return next;
}
