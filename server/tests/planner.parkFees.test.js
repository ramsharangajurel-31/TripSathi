import assert from "node:assert/strict";
import fs from "node:fs";
import { describe, it } from "node:test";

import { buildProtectedAreas } from "../scripts/lib/protectedAreas.js";
import { createCatalog } from "../src/services/planner/catalog.js";
import { getTripCosts } from "../src/services/planner/costs.js";
import { PlanningError, generateTrip, validateRequirements } from "../src/services/planner/generator.js";
import { getParkFeeLines, snapshotParkFees } from "../src/services/planner/parkFees.js";
import { getScenarioDefaults, simulateTrip } from "../src/services/planner/whatIf.js";
import { TODAY, validInput } from "./support/plannerInput.js";
import { loadSeedCatalog } from "./support/seedCatalog.js";

const seed = loadSeedCatalog();
const data = (name) => fs.readFileSync(new URL(`../data/seed/${name}`, import.meta.url), "utf8");
const links = JSON.parse(data("protected-area-links.json")).links;

// The real fee file, as the catalog loader would give it to the planner.
const { records } = buildProtectedAreas(data("protected-area-fees.csv"), links);
const withFees = createCatalog({
  destinations: seed.destinations,
  activities: seed.activities,
  protectedAreas: records.map((area) => ({ ...area, sourceName: area.dataSource.name })),
});

const plan = (catalog, overrides = {}, options = {}) =>
  generateTrip(catalog, validInput({ destinationIds: ["chitwan"], budgetTotal: 90000, ...overrides }), {
    today: TODAY,
    ...options,
  });
const withPrefs = (preferences) => ({
  preferences: { accommodation: "hotel", transport: "tourist-bus", intensity: "moderate", pace: "balanced", ...preferences },
});

describe("park fees: the data files", () => {
  const known = new Set(JSON.parse(data("destinations.json")).map((item) => item.slug));
  const national = fs
    .readdirSync(new URL("../data/seed/national/", import.meta.url))
    .filter((name) => name.endsWith(".json") && name !== "locations.json" && name !== "media.json")
    .flatMap((name) =>
      JSON.parse(fs.readFileSync(new URL(`../data/seed/national/${name}`, import.meta.url), "utf8")).destinations.map(
        (item) => item.slug
      )
    );
  for (const slug of national) known.add(slug);

  it("loads all 20 rows with no problem and every linked destination exists", () => {
    const result = buildProtectedAreas(data("protected-area-fees.csv"), links, { knownDestinations: known });
    assert.deepEqual(result.errors, []);
    assert.equal(result.records.length, 20);
  });

  it("stores every area as estimated, with a source and a checked date", () => {
    for (const area of records) {
      assert.equal(area.verificationStatus, "estimated");
      assert.match(area.checkedOn, /^\d{4}-\d{2}-\d{2}$/);
      assert.match(area.dataSource.url, /^https:\/\//);
    }
  });

  it("keeps the figures exactly as in the CSV", () => {
    const chitwan = records.find((area) => area.slug === "chitwan-national-park");
    assert.deepEqual(chitwan.fees, { nepali: 150, saarc: 1000, foreigner: 2000 });
    assert.equal(chitwan.childFreeBelowAge, 10);
  });

  it("reports a bad row instead of guessing", () => {
    const csv = [
      "protected_area,category,nepali_fee_npr_per_person_per_entry,saarc_fee_npr_per_person_per_entry,foreigner_fee_npr_per_person_per_entry,child_discount,source_name,source_url,source_note,checked_on",
      "Test Park,National Park,abc,10,20,Below 10 years free,Src,https://example.org,,2026-01-01",
      "Other Park,National Park,1,2,3,Free for all,Src,https://example.org,,2026-01-01",
      "Third Park,National Park,1,2,3,Below 10 years free,Src,https://example.org,,2026-01-01",
    ].join("\n");
    const result = buildProtectedAreas(csv, { "Test Park": [], "Other Park": [], "Third Park": ["nowhere"] }, { knownDestinations: known });
    assert.equal(result.records.length, 0);
    assert.equal(result.errors.length, 3);
    assert.match(result.errors[0], /nepali fee is not a whole number/);
    assert.match(result.errors[1], /child rule/);
    assert.match(result.errors[2], /unknown destinations: nowhere/);
  });

  it("reads quoted cells and a byte-order mark", () => {
    const csv = `\uFEFFprotected_area,category,nepali_fee_npr_per_person_per_entry,saarc_fee_npr_per_person_per_entry,foreigner_fee_npr_per_person_per_entry,child_discount,source_name,source_url,source_note,checked_on\n"Quoted, Park",National Park,1,2,3,Below 10 years free,Src,https://example.org,"a, b",2026-01-01`;
    const result = buildProtectedAreas(csv, { "Quoted, Park": [] });
    assert.deepEqual(result.errors, []);
    assert.equal(result.records[0].name, "Quoted, Park");
    assert.equal(result.records[0].sourceNote, "a, b");
  });

  it("asks for every column", () => {
    assert.match(buildProtectedAreas("a,b\n1,2", {}).errors[0], /missing the columns/);
  });
});

describe("park fees: the snapshot", () => {
  it("includes only the areas of the destinations visited", () => {
    assert.deepEqual(snapshotParkFees(withFees, ["pokhara"]), []);
    assert.deepEqual(snapshotParkFees(withFees, ["chitwan"]).map((item) => item.slug), ["chitwan-national-park"]);
    assert.deepEqual(
      snapshotParkFees(withFees, ["mustang", "chitwan"]).map((item) => item.slug),
      ["annapurna-conservation-area", "chitwan-national-park"]
    );
  });

  it("charges an area once, even when two linked destinations are visited", () => {
    const list = snapshotParkFees(withFees, ["mustang", "ghandruk"]);
    assert.equal(list.length, 1);
    assert.deepEqual(list[0].destinations.sort(), ["ghandruk", "mustang"]);
  });

  it("gives no fees when the catalog has no protected areas", () => {
    assert.deepEqual(snapshotParkFees(seed, ["chitwan"]), []);
  });
});

describe("park fees: trips", () => {
  const without = plan(seed);
  const nepali = plan(withFees);

  it("changes nothing for a trip that visits no protected area", () => {
    const pokhara = generateTrip(withFees, validInput(), { today: TODAY });
    assert.equal(getTripCosts(pokhara).total, 36225); // the verified figure
    assert.equal(getTripCosts(pokhara).parkFees, 0);
    assert.equal(pokhara.parkFees.length, 0);
  });

  it("adds the Nepali fee for every adult, once, without the miscellaneous buffer", () => {
    const base = getTripCosts(without);
    const costs = getTripCosts(nepali);
    assert.equal(costs.parkFees, 150 * 3);
    assert.equal(costs.misc, base.misc);
    assert.equal(costs.total, base.total + 450);
  });

  it("uses the SAARC and foreigner fees when chosen", () => {
    assert.equal(getTripCosts(plan(withFees, withPrefs({ nationality: "saarc" }))).parkFees, 1000 * 3);
    assert.equal(getTripCosts(plan(withFees, withPrefs({ nationality: "foreigner" }))).parkFees, 2000 * 3);
  });

  it("does not charge children (counted as under 10)", () => {
    const trip = plan(withFees, { adults: 2, children: 2 });
    assert.equal(getTripCosts(trip).parkFees, 300);
    assert.equal(getParkFeeLines(trip)[0].payers, 2);
  });

  it("charges each area of a multi-area trip", () => {
    const trip = plan(withFees, { destinationIds: ["chitwan", "everest-region"], budgetTotal: 400000 }, {});
    assert.equal(getTripCosts(trip).parkFees, (150 + 100) * 3);
  });

  it("says in a warning that the fees are included and not yet verified", () => {
    const warning = nepali.warnings.find((item) => item.code === "PARK_FEES");
    assert.ok(warning);
    assert.match(warning.message, /Chitwan National Park/);
    assert.match(warning.message, /awaiting verification/);
    assert.equal(warning.details.total, 450);
    assert.equal(nepali.parkFees[0].verificationStatus, "estimated");
  });

  it("counts the fee when it trims activities to fit the budget", () => {
    const tight = plan(withFees, { budgetTotal: getTripCosts(without).total + 100 });
    assert.ok(getTripCosts(tight).total <= getTripCosts(without).total + 100 || tight.warnings.some((w) => w.code === "OVER_BUDGET"));
  });

  it("rejects a nationality that does not exist", () => {
    const { errors } = validateRequirements(withFees, validInput(withPrefs({ nationality: "martian" })), { today: TODAY });
    assert.deepEqual(errors.map((item) => item.field), ["preferences.nationality"]);
    assert.throws(() => plan(withFees, withPrefs({ nationality: "martian" })), PlanningError);
  });

  it("defaults to Nepali when no nationality is given", () => {
    assert.equal(nepali.preferences.nationality, "nepali");
  });

  it("is deterministic", () => {
    assert.deepEqual(plan(withFees), plan(withFees));
  });
});

describe("park fees: what-if", () => {
  const trip = plan(withFees);

  it("recalculates the fee when the number of travellers changes", () => {
    const scenario = { ...getScenarioDefaults(trip), adults: 5 };
    const result = simulateTrip(withFees, trip, scenario);
    assert.deepEqual(result.errors, {});
    assert.equal(result.after.parkFees, 150 * 5);
    assert.equal(result.deltas.parkFees, 150 * 2);
  });

  it("keeps the fee when a trip is re-planned", () => {
    const scenario = { ...getScenarioDefaults(trip), pace: "relaxed" };
    const result = simulateTrip(withFees, trip, scenario);
    assert.equal(result.after.parkFees, 450);
  });
});

describe("park fees: older trips", () => {
  it("cost nothing extra when they have no snapshot", () => {
    const old = { ...plan(seed) };
    delete old.parkFees;
    assert.equal(getTripCosts(old).parkFees, 0);
    assert.deepEqual(getParkFeeLines(old), []);
  });
});
