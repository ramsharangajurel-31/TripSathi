// Turns an attraction into a simple "Visit ..." activity, so a destination that
// has attractions but no activities still gets a planned itinerary.
//
// Nothing here is invented about prices: the attraction's entry fee is used
// when it is known. When it is not, the activity costs 0 in the estimate and
// its description says that the fee is not included.

// attraction type -> how the activity is described to the planner
const BY_TYPE = {
  "Religious site": { category: "religious", intensity: "easy", bestTime: "morning", hours: 1.5 },
  Cultural: { category: "culture", intensity: "easy", bestTime: "afternoon", hours: 2 },
  "Historical site": { category: "historical", intensity: "easy", bestTime: "morning", hours: 2 },
  Museum: { category: "culture", intensity: "easy", bestTime: "afternoon", hours: 1.5 },
  Nature: { category: "nature", intensity: "easy", bestTime: "morning", hours: 2.5 },
  Viewpoint: { category: "photography", intensity: "easy", bestTime: "morning", hours: 1.5 },
  Wildlife: { category: "wildlife", intensity: "easy", bestTime: "morning", hours: 3 },
  "Trail / trek": { category: "trekking", intensity: "moderate", bestTime: "morning", hours: 4 },
  Adventure: { category: "adventure", intensity: "moderate", bestTime: "morning", hours: 3 },
  Other: { category: "culture", intensity: "easy", bestTime: "afternoon", hours: 2 },
};

export const FEE_NOTE = "Entry fee not yet known, so it is not in the cost estimate.";
export const MAX_PER_DESTINATION = 4;

/** An activity record for one attraction (plain data, without the destination). */
export function activityFromAttraction(attraction) {
  const rule = BY_TYPE[attraction.type] ?? BY_TYPE.Other;
  const known = Number.isInteger(attraction.entryFee) && attraction.entryFee >= 0;

  const base = String(attraction.description || "").trim();
  const description = [base, known ? "" : FEE_NOTE].filter(Boolean).join(" ").slice(0, 300);

  return {
    name: `Visit ${attraction.name}`.slice(0, 80),
    description,
    category: rule.category,
    durationHours: attraction.visitDurationHours ?? rule.hours,
    costPerPerson: known ? attraction.entryFee : 0,
    intensity: rule.intensity,
    bestTime: rule.bestTime,
    dataSource: { name: "Derived from the attraction list" },
    verificationStatus: "estimated",
  };
}

/**
 * Up to `max` activities from a destination's attractions, taking different
 * kinds first so the days are varied. `attractions` are plain objects.
 */
export function pickActivities(attractions, max = MAX_PER_DESTINATION) {
  const remaining = [...attractions].sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const picked = [];
  const seenCategories = new Set();

  // First pass: one of each kind. Second pass: whatever is left.
  for (const pass of [0, 1]) {
    for (let index = 0; index < remaining.length && picked.length < max; ) {
      const candidate = remaining[index];
      const category = (BY_TYPE[candidate.type] ?? BY_TYPE.Other).category;
      if (pass === 0 && seenCategories.has(category)) {
        index += 1;
        continue;
      }
      seenCategories.add(category);
      picked.push(candidate);
      remaining.splice(index, 1);
    }
  }

  return picked.map(activityFromAttraction);
}
