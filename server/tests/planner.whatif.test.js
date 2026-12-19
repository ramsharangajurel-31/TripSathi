import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { createCatalog } from "../src/services/planner/catalog.js";
import { generateTrip } from "../src/services/planner/generator.js";
import {
  getScenarioDefaults,
  hasChanges,
  itemKey,
  needsReplan,
  simulateTrip,
  validateScenario,
} from "../src/services/planner/whatIf.js";
import { TODAY, validInput } from "./support/plannerInput.js";
import { loadSeedCatalog } from "./support/seedCatalog.js";

const catalog = loadSeedCatalog();
const trip = generateTrip(catalog, validInput(), { today: TODAY }); // 4 days in Pokhara, NPR 36,225
const defaults = getScenarioDefaults(trip);
const run = (changes, subject = trip, useCatalog = catalog) =>
  simulateTrip(useCatalog, subject, { ...getScenarioDefaults(subject), ...changes });
const BOATING = "pokhara:phewa-lake-boating";

describe("what-if: basics", () => {
  it("a scenario equal to the trip changes nothing", () => {
    const result = run({});

    assert.deepEqual(result.errors, {});
    assert.equal(result.changed, false);
    assert.equal(result.replanned, false);
    assert.equal(result.after.total, 36225);
    assert.deepEqual(Object.values(result.deltas).filter((value) => value !== 0), []);
    assert.deepEqual(result.simulated.days, trip.days);
    assert.deepEqual(result.warnings, []);
    assert.deepEqual(
      [result.counts.daysBefore, result.counts.daysAfter, result.counts.activitiesBefore, result.counts.activitiesAfter],
      [4, 4, 5, 5]
    );
    assert.equal(result.activityList.length, 5);
  });

  it("reads the defaults from the trip", () => {
    assert.deepEqual(defaults, {
      budgetTotal: 45000,
      days: 4,
      adults: 3,
      children: 0,
      accommodation: "hotel",
      transport: "tourist-bus",
      intensity: "moderate",
      pace: "balanced",
      excluded: [],
      departureDate: trip.departureDate,
      destinationIds: ["pokhara"],
    });
    assert.equal(hasChanges(trip, defaults), false);
    assert.equal(hasChanges(trip, { ...defaults, excluded: ["x"] }), true);
    assert.equal(needsReplan(trip, { ...defaults, days: 5 }), true);
    assert.equal(needsReplan(trip, { ...defaults, budgetTotal: 1 }), false);
  });

  it("rejects invalid values and simulates nothing", () => {
    const result = run({ days: 0, children: 11, budgetTotal: 100, adults: 0, accommodation: "castle", excluded: "x" });

    for (const field of ["days", "children", "budgetTotal", "adults", "accommodation", "excluded"]) {
      assert.ok(field in result.errors, field);
    }
    assert.equal(result.simulated, null);
    assert.equal(result.counts, null);
    assert.equal(result.changed, true);
    assert.equal(result.after.total, 36225);

    // Text is refused: the API layer converts it to numbers first.
    assert.ok("budgetTotal" in validateScenario(trip, { ...defaults, budgetTotal: "30000" }));
    assert.deepEqual(validateScenario(trip, defaults), {});
    assert.ok("budgetTotal" in validateScenario(trip, null));
  });
});

describe("what-if: adjusting the plan", () => {
  it("a lower budget shows the plan as over budget without changing the costs", () => {
    const result = run({ budgetTotal: 30000 });

    assert.equal(result.replanned, false);
    assert.equal(result.after.total, 36225);
    assert.equal(result.after.remaining, -6225);
    assert.equal(result.after.overBy, 6225);
    assert.equal(result.after.usedPercent, 121); // 120.75 rounds up
    assert.equal(result.deltas.total, 0);
    assert.equal(result.deltas.remaining, -15000);
    assert.equal(result.simulated.budget.total, 30000);
  });

  it("changes the group size: 2 adults, and 3 adults with 2 children", () => {
    const fewer = run({ adults: 2 });
    assert.equal(fewer.after.total, 24150);
    assert.equal(fewer.after.perPerson, 12075);
    assert.equal(fewer.deltas.total, -12075);

    const family = run({ adults: 3, children: 2 });
    assert.equal(family.after.payingUnits, 4);
    assert.equal(family.after.total, 48300);
    assert.equal(family.after.perPerson, 9660);
  });

  it("re-prices accommodation: homestay saves NPR 2,835, resort costs more", () => {
    const homestay = run({ accommodation: "homestay" });

    assert.equal(homestay.after.total, 33390);
    assert.equal(homestay.after.accommodation, 6300);
    assert.equal(homestay.deltas.total, -2835);
    assert.equal(homestay.simulated.days[0].accommodation.label, "Homestay stay in Pokhara");
    assert.equal(homestay.simulated.days[0].accommodation.costPerPerson, 700);
    assert.equal(homestay.simulated.days[3].accommodation, null);
    assert.equal(homestay.simulated.preferences.accommodation, "homestay");

    const resort = run({ accommodation: "resort" });
    assert.equal(resort.after.total, 45675);
    assert.equal(resort.after.isOverBudget, true);
  });

  it("re-prices transport: private car NPR 47,565, flight NPR 79,065", () => {
    const car = run({ transport: "private-car" });

    assert.equal(car.after.total, 47565);
    assert.equal(car.after.transport, 21600);
    assert.equal(car.after.remaining, -2565);
    assert.equal(car.deltas.total, 11340);
    assert.equal(car.simulated.days[0].transport.label, "Private car Kathmandu → Pokhara (about 5 hours); Local taxis and rickshaws");
    assert.equal(car.simulated.days[0].transport.costPerPerson, 3300);
    assert.equal(car.simulated.days[1].transport.costPerPerson, 300); // a day without travel is untouched
    assert.equal(car.simulated.days[3].transport.label, "Private car Pokhara → Kathmandu (about 5 hours); Local taxis and rickshaws");

    const flight = run({ transport: "flight" });
    assert.equal(flight.after.total, 79065);
    assert.equal(flight.simulated.days[0].transport.label, "Domestic flight Kathmandu → Pokhara (about 30 min); Local taxis and rickshaws");
  });

  it("unticked activities are removed from the cost, by catalog id", () => {
    const result = run({ excluded: [BOATING] });

    assert.equal(result.after.total, 33705);
    assert.equal(result.deltas.activities, -2400);
    assert.equal(result.counts.activitiesAfter, 4);
    assert.equal(result.activityList.length, 5);
    assert.ok(result.activityList.some((item) => item.key === BOATING));

    assert.equal(run({ excluded: ["no-such-activity"] }).after.total, 36225); // unknown ids are harmless
    assert.equal(run({ excluded: result.activityList.map((item) => item.key) }).after.total, 29610); // nothing paid left
  });

  it("uses a catalog id, or the item's own id for a custom activity, as the key", () => {
    assert.equal(itemKey({ activityId: "pokhara:phewa-lake-boating", id: "d3-afternoon-0" }), BOATING);
    assert.equal(itemKey({ activityId: null, id: "custom-1" }), "custom-1");
  });
});

describe("what-if: re-planning", () => {
  it("5 days re-plan the itinerary: NPR 42,840", () => {
    const result = run({ days: 5 });

    assert.equal(result.replanned, true);
    assert.equal(result.after.total, 42840);
    assert.equal(result.after.remaining, 2160);
    assert.equal(result.deltas.total, 6615);
    assert.equal(result.simulated.days.length, 5);
    assert.equal(result.simulated.returnDate, "2027-03-14");
    assert.equal(result.counts.daysAfter, 5);
    assert.equal(result.warnings.length, 1);
    assert.match(result.warnings[0], /re-plans/);
  });

  it("Easy intensity re-plans without the moderate pagoda hike: NPR 35,280", () => {
    const result = run({ intensity: "easy" });

    assert.equal(result.replanned, true);
    assert.equal(result.after.total, 35280);
    assert.equal(result.deltas.total, -945);
    assert.equal(result.counts.activitiesAfter, 4);
    assert.equal(result.activityList.some((item) => item.name === "World Peace Pagoda hike"), false);
  });

  it("counts the activities available at each intensity level", () => {
    const at = (intensity) => run({ intensity }).counts.availableAfter;

    assert.deepEqual(at("easy"), { total: 4, matching: 3 });
    assert.deepEqual(at("moderate"), { total: 5, matching: 4 });
    assert.deepEqual(at("challenging"), { total: 6, matching: 5 });
    assert.deepEqual(run({}).counts.availableBefore, { total: 5, matching: 4 });
  });

  it("warns that manual edits are lost when a re-plan happens", () => {
    const edited = { ...trip, editedAt: "2027-02-01T00:00:00.000Z" };
    const result = run({ days: 5 }, edited);

    assert.equal(result.warnings.length, 2);
    assert.match(result.warnings[1], /manual edits/);
    assert.equal(run({ budgetTotal: 30000 }, edited).warnings.length, 0); // adjusting keeps them
  });

  it("reports a destination that is no longer available instead of crashing", () => {
    const reduced = createCatalog({
      destinations: catalog.destinations.filter((item) => item.slug !== "pokhara"),
      activities: catalog.activities,
    });

    const replanned = run({ days: 5 }, trip, reduced);
    assert.match(replanned.errors.general, /pokhara/);
    assert.equal(replanned.simulated, null);

    // An existing trip can still be adjusted: no catalog lookup is needed.
    const adjusted = run({ budgetTotal: 30000 }, trip, reduced);
    assert.deepEqual(adjusted.errors, {});
    assert.equal(adjusted.after.remaining, -6225);
  });

  it("never modifies the saved trip", () => {
    const snapshot = JSON.parse(JSON.stringify(trip));

    run({ accommodation: "homestay", transport: "private-car", excluded: [BOATING], adults: 2 });
    run({ days: 5 });
    run({ intensity: "easy" });

    assert.deepEqual(trip, snapshot);
  });
});