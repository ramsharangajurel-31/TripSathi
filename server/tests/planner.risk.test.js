import assert from "node:assert/strict";
import fs from "node:fs";
import { describe, it } from "node:test";

import { RiskProfile } from "../src/models/index.js";
import { createCatalog } from "../src/services/planner/catalog.js";
import { getFeasibility } from "../src/services/planner/feasibility.js";
import { acclimatisationDaysNeeded, assessTrip } from "../src/services/planner/risk/assess.js";
import { parseSeasonMonths } from "../src/services/planner/risk/seasons.js";
import { scoreTrip } from "../src/services/planner/scoring/index.js";

const sorted = (set) => [...set].sort((a, b) => a - b);
const place = (slug, altitudeM, bestSeason = "Oct – Nov", name = slug) => ({ slug, name, altitudeM, bestSeason, interests: [] });

const catalog = (riskProfiles = []) =>
  createCatalog({
    destinations: [
      place("lowland", 150, "Oct – Mar", "Lowland"),
      place("pass", 4130, "Mar – May, Oct – Nov", "High Pass"),
      place("shrine", 3800, "Apr – Jun, Sep – Nov", "Shrine"),
      place("airstrip", 2860, "Mar – May, Oct – Nov", "Airstrip"),
    ],
    riskProfiles,
  });

// A trip with `count` days at each listed destination, starting on `departureDate`.
const trip = (departureDate, ...stops) => {
  const days = [];
  for (const [destinationId, count] of stops) {
    for (let index = 0; index < count; index += 1) days.push({ dayNumber: days.length + 1, destinationId });
  }
  return { departureDate, destinationIds: stops.map(([id]) => id), days, preferences: {}, budget: { total: 100000 } };
};

const codes = (result) => result.items.map((item) => item.code);

describe("reading a best season", () => {
  it("reads ranges, lists and ranges that wrap the year", () => {
    assert.deepEqual(sorted(parseSeasonMonths("Oct – Nov, Mar – Apr")), [3, 4, 10, 11]);
    assert.deepEqual(sorted(parseSeasonMonths("Nov – Mar")), [1, 2, 3, 11, 12]);
    assert.deepEqual(sorted(parseSeasonMonths("May – Sep")), [5, 6, 7, 8, 9]);
    assert.deepEqual(sorted(parseSeasonMonths("Jul")), [7]);
  });

  it("reads all 15 patterns used by the real destinations", () => {
    const patterns = new Set();
    for (const file of fs.readdirSync(new URL("../data/seed/national/", import.meta.url))) {
      if (!file.endsWith(".json") || ["locations.json", "media.json"].includes(file)) continue;
      const content = JSON.parse(fs.readFileSync(new URL(`../data/seed/national/${file}`, import.meta.url), "utf8"));
      for (const item of content.destinations) patterns.add(item.bestSeason);
    }
    assert.equal(patterns.size, 15);
    for (const text of patterns) assert.ok(parseSeasonMonths(text)?.size > 0, text);
  });

  it("gives null for text it cannot read, so the season is not judged", () => {
    for (const text of ["", "   ", null, undefined, "whenever", "Foo – Bar", "Oct – Nov – Dec"]) assert.equal(parseSeasonMonths(text), null, String(text));
  });

  it("year-round means every month", () => {
    assert.equal(parseSeasonMonths("Year-round").size, 12);
  });
});

describe("days needed to acclimatise (hand-calculated)", () => {
  it("is 0 below 2,750 m", () => {
    assert.equal(acclimatisationDaysNeeded(150), 0);
    assert.equal(acclimatisationDaysNeeded(2749), 0);
    assert.equal(acclimatisationDaysNeeded(undefined), 0);
  });

  it("is 2 days from 2,750 m up to 3,000 m", () => {
    assert.equal(acclimatisationDaysNeeded(2750), 2);
    assert.equal(acclimatisationDaysNeeded(2860), 2);
    assert.equal(acclimatisationDaysNeeded(3000), 2);
  });

  it("adds a night per 500 m and a rest night per 1,000 m above 3,000 m", () => {
    assert.equal(acclimatisationDaysNeeded(3540), 4); // 2 + ceil(540/500)=2 + floor(0.54)=0
    assert.equal(acclimatisationDaysNeeded(3800), 4); // 2 + ceil(800/500)=2 + 0
    assert.equal(acclimatisationDaysNeeded(4130), 6); // 2 + ceil(1130/500)=3 + floor(1.13)=1
    assert.equal(acclimatisationDaysNeeded(5416), 9); // 2 + ceil(2416/500)=5 + floor(2.4)=2
  });

  it("never falls as the altitude rises", () => {
    let previous = 0;
    for (let metres = 0; metres <= 6000; metres += 25) {
      const days = acclimatisationDaysNeeded(metres);
      assert.ok(days >= previous, `${metres} m`);
      previous = days;
    }
  });
});

describe("season rule", () => {
  it("in season: no problem", () => {
    const result = assessTrip(catalog(), trip("2027-11-05", ["lowland", 3]));
    assert.ok(!codes(result).includes("OUT_OF_SEASON"));
    assert.equal(result.riskClass, "low");
  });

  it("all days outside the season: moderate, a soft violation, with better months", () => {
    const result = assessTrip(catalog(), trip("2027-07-10", ["lowland", 3]));
    const item = result.items.find((entry) => entry.code === "OUT_OF_SEASON");
    assert.equal(item.severity, "moderate");
    assert.equal(item.hard, false);
    assert.equal(item.violation, true);
    assert.equal(result.betterMonths.lowland, "Jan, Feb, Mar, Oct, Nov, Dec");
    assert.equal(result.riskClass, "moderate");
  });

  it("some days outside: only a note, not a violation", () => {
    // Lowland is "Oct – Mar": days on 29, 30 Mar are in, 1 Apr is out.
    const result = assessTrip(catalog(), trip("2027-03-30", ["lowland", 3]));
    const item = result.items.find((entry) => entry.code === "PART_OUT_OF_SEASON");
    assert.equal(item.severity, "info");
    assert.equal(item.violation, false);
    assert.ok(!codes(result).includes("OUT_OF_SEASON"));
    assert.equal(result.riskClass, "low");
  });
});

describe("altitude rule", () => {
  const stay = (days) => assessTrip(catalog(), trip("2027-10-20", ["pass", days]));

  it("meets the guide: a note only", () => {
    const result = stay(6);
    assert.deepEqual(codes(result), ["ALTITUDE_NOTE"]);
    assert.equal(result.riskClass, "low");
  });

  it("one day short: moderate, soft", () => {
    const item = stay(5).items.find((entry) => entry.code === "ACCLIMATISATION");
    assert.equal(item.severity, "moderate");
    assert.equal(item.hard, false);
  });

  it("two or more days short: high, still soft", () => {
    const item = stay(4).items.find((entry) => entry.code === "ACCLIMATISATION");
    assert.equal(item.severity, "high");
    assert.equal(item.hard, false);
  });

  it("less than half the days needed at 4,000 m or more: extreme and infeasible", () => {
    // Needs 6; 2 days is under half.
    const item = stay(2).items.find((entry) => entry.code === "EXTREME_ASCENT");
    assert.equal(item.hard, true);
    assert.equal(item.severity, "severe");
    // Exactly half (3 days) is not extreme.
    assert.ok(!codes(stay(3)).includes("EXTREME_ASCENT"));
  });

  it("is never extreme below 4,000 m", () => {
    const result = assessTrip(catalog(), trip("2027-10-20", ["shrine", 1]));
    assert.ok(!codes(result).includes("EXTREME_ASCENT"));
    assert.ok(codes(result).includes("ACCLIMATISATION"));
  });
});

describe("risk profile rules", () => {
  const profiles = [
    {
      destination: "pass",
      flightDependent: false,
      closedMonths: [1, 2],
      closedNote: "snow on the pass",
      hazards: [
        { type: "snow-cold", months: [12, 1, 2], severity: "high", note: "Heavy snow closes high trails." },
        { type: "monsoon-road", months: [7], severity: "moderate", note: "Landslides are common." },
      ],
      permits: [{ name: "Restricted permit", restricted: true, note: "Arrange through an agency." }],
    },
    { destination: "airstrip", flightDependent: true, closedMonths: [], hazards: [], permits: [] },
  ];

  it("a closed month is a hard, severe problem", () => {
    const result = assessTrip(catalog(profiles), trip("2027-01-10", ["pass", 6]));
    const item = result.items.find((entry) => entry.code === "CLOSED_IN_SEASON");
    assert.equal(item.hard, true);
    assert.match(item.message, /snow on the pass/);
    assert.equal(result.riskClass, "severe");
    assert.ok(result.violations.some((violation) => violation.hard));
  });

  it("a hazard outside its months does not appear", () => {
    const result = assessTrip(catalog(profiles), trip("2027-10-20", ["pass", 6]));
    assert.ok(!codes(result).some((code) => code.startsWith("HAZARD_")));
    assert.ok(!codes(result).includes("CLOSED_IN_SEASON"));
  });

  it("a high hazard is a violation; a moderate one is only a note", () => {
    const snow = assessTrip(catalog(profiles), trip("2027-12-05", ["pass", 6])).items.find((item) => item.code === "HAZARD_SNOW_COLD");
    assert.equal(snow.violation, true);
    const rain = assessTrip(catalog(profiles), trip("2027-07-05", ["pass", 6])).items.find((item) => item.code === "HAZARD_MONSOON_ROAD");
    assert.equal(rain.violation, false);
    assert.equal(rain.severity, "moderate");
  });

  it("flights: no spare day is flagged only when the trip ends at a flight-dependent place", () => {
    const endsThere = assessTrip(catalog(profiles), trip("2027-10-20", ["lowland", 2], ["airstrip", 2]));
    assert.ok(codes(endsThere).includes("FLIGHT_NO_BUFFER"));
    const endsElsewhere = assessTrip(catalog(profiles), trip("2027-10-20", ["airstrip", 2], ["lowland", 2]));
    assert.ok(!codes(endsElsewhere).includes("FLIGHT_NO_BUFFER"));
  });

  it("lists the permits to arrange, with the restricted flag", () => {
    const result = assessTrip(catalog(profiles), trip("2027-10-20", ["pass", 6]));
    assert.deepEqual(result.permits.map((permit) => [permit.name, permit.restricted]), [["Restricted permit", true]]);
  });

  it("says when a high destination has no profile, and stays honest about it", () => {
    const result = assessTrip(catalog(), trip("2027-10-20", ["pass", 6]));
    assert.match(result.dataNotes[0], /No risk profile exists yet for High Pass/);
    assert.ok(result.dataNotes.some((note) => /not live advisories/.test(note)));
  });
});

describe("assessTrip", () => {
  it("is deterministic and does not change the trip", () => {
    const input = trip("2027-07-10", ["pass", 3]);
    const before = JSON.stringify(input);
    const first = JSON.stringify(assessTrip(catalog(), input));
    for (let run = 0; run < 100; run += 1) assert.equal(JSON.stringify(assessTrip(catalog(), input)), first);
    assert.equal(JSON.stringify(input), before);
  });

  it("the risk class is the worst item", () => {
    assert.equal(assessTrip(catalog(), trip("2027-10-20", ["pass", 5])).riskClass, "moderate");
    assert.equal(assessTrip(catalog(), trip("2027-10-20", ["pass", 4])).riskClass, "high");
    assert.equal(assessTrip(catalog(), trip("2027-10-20", ["pass", 2])).riskClass, "severe");
  });
});

describe("through the shared score", () => {
  it("a closed destination makes the plan infeasible, even with money to spare", () => {
    const profiles = [{ destination: "pass", closedMonths: [1], hazards: [], permits: [] }];
    const result = scoreTrip(catalog(profiles), trip("2027-01-10", ["pass", 6]));
    assert.equal(result.classification, "infeasible");
    assert.ok(result.violations.some((item) => item.code === "CLOSED_IN_SEASON"));
    assert.equal(result.score, 0);
  });

  it("too few days at altitude makes the plan less suitable", () => {
    const result = scoreTrip(catalog(), trip("2027-10-20", ["pass", 5]));
    assert.ok(["less-suitable", "infeasible"].includes(result.classification));
    assert.ok(result.violations.some((item) => item.code === "ACCLIMATISATION"));
  });

  it("an in-season low plan has full season and risk components", () => {
    const result = scoreTrip(catalog(), trip("2027-11-05", ["lowland", 3]));
    assert.equal(result.components.seasonFit.value, 1);
    assert.equal(result.components.riskPenalty.value, 1);
  });

  it("an out-of-season plan scores lower than the same plan in season", () => {
    const inSeason = scoreTrip(catalog(), trip("2027-11-05", ["lowland", 3]));
    const outSeason = scoreTrip(catalog(), trip("2027-07-05", ["lowland", 3]));
    assert.ok(outSeason.score < inSeason.score);
  });
});

describe("feasibility report", () => {
  it("has the class, risk class, items worst first, permits, better months and the disclaimer", () => {
    const profiles = [{ destination: "pass", closedMonths: [], hazards: [{ type: "monsoon-road", months: [7], severity: "moderate", note: "Landslides are common." }], permits: [{ name: "Permit", restricted: false }] }];
    const report = getFeasibility(catalog(profiles), trip("2027-07-10", ["pass", 4]));

    assert.ok(["feasible", "less-suitable", "infeasible"].includes(report.classification));
    assert.equal(report.riskClass, "high");
    assert.equal(report.items[0].code, "ACCLIMATISATION");
    assert.ok(report.permits.length === 1);
    assert.ok(report.betterMonths.pass);
    assert.match(report.disclaimer, /not live advisories/);
    const order = ["info", "moderate", "high", "severe"];
    for (let index = 1; index < report.items.length; index += 1) {
      const a = report.items[index - 1];
      const b = report.items[index];
      assert.ok(Number(a.hard) >= Number(b.hard));
      if (a.hard === b.hard) assert.ok(order.indexOf(a.severity) >= order.indexOf(b.severity));
    }
  });
});

describe("the draft risk profile data", () => {
  const { profiles } = JSON.parse(fs.readFileSync(new URL("../data/seed/risk-profiles.json", import.meta.url), "utf8"));

  it("has a profile for every destination at or above 2,500 m and for the flight places", () => {
    assert.ok(profiles.length >= 30);
    const slugs = new Set(profiles.map((item) => item.destination));
    for (const slug of ["annapurna-circuit", "everest-region", "upper-mustang", "manaslu", "rara-lake", "simikot"]) assert.ok(slugs.has(slug), slug);
    assert.equal(slugs.size, profiles.length, "no duplicates");
  });

  it("every profile passes the model's validation", async () => {
    for (const data of profiles) await new RiskProfile({ ...data, verificationStatus: "estimated" }).validate();
  });

  it("is marked as a draft, not verified", () => {
    for (const data of profiles) assert.match(data.note, /not verified|Not verified/);
    assert.ok(profiles.every((item) => item.verificationStatus === undefined));
  });

  it("restricted-area permits carry the restricted flag and no fee", () => {
    const restricted = profiles.filter((item) => item.permits.some((permit) => permit.restricted));
    assert.deepEqual(restricted.map((item) => item.destination).sort(), ["kanchenjunga-region", "limi-valley", "manaslu", "tsum-valley", "upper-dolpo", "upper-mustang"]);
    for (const item of restricted) assert.ok(item.permits.every((permit) => !/\d{3,}/.test(permit.note)), "no fee amounts");
  });
});
