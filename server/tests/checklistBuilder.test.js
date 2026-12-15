import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { CHECKLIST_GROUPS, MAX_CHECKLIST_ITEMS, buildChecklist, seasonOf } from "../src/services/checklistBuilder.js";

const trip = (overrides = {}) => ({ departureDate: "2027-01-10", interests: [], travelers: { adults: 2, children: 0 }, ...overrides });
const ids = (list) => list.map((entry) => entry.id);

describe("the suggested checklist", () => {
  it("maps months to seasons", () => {
    assert.equal(seasonOf("2027-12-01"), "winter");
    assert.equal(seasonOf("2027-02-28"), "winter");
    assert.equal(seasonOf("2027-04-10"), "spring");
    assert.equal(seasonOf("2027-07-10"), "monsoon");
    assert.equal(seasonOf("2027-10-10"), "autumn");
  });

  it("always has the basics, all unticked, with unique ids and known groups", () => {
    const list = buildChecklist(trip());
    assert.ok(ids(list).includes("doc-id") && ids(list).includes("tech-power-bank"));
    assert.equal(new Set(ids(list)).size, list.length);
    assert.ok(list.every((entry) => !entry.done && !entry.custom && CHECKLIST_GROUPS.includes(entry.group)));
    assert.ok(list.length <= MAX_CHECKLIST_ITEMS);
  });

  it("follows the season", () => {
    assert.ok(ids(buildChecklist(trip({ departureDate: "2027-01-10" }))).includes("clothes-warm-jacket"));
    assert.ok(ids(buildChecklist(trip({ departureDate: "2027-07-10" }))).includes("clothes-rain-jacket"));
    assert.ok(!ids(buildChecklist(trip({ departureDate: "2027-07-10" }))).includes("clothes-warm-jacket"));
  });

  it("adds items for interests and for children, without repeating any", () => {
    const list = buildChecklist(trip({ interests: ["trekking", "wildlife", "nature"], travelers: { adults: 2, children: 1 } }));
    assert.ok(ids(list).includes("trek-boots") && ids(list).includes("wild-binoculars") && ids(list).includes("kids-snacks"));
    assert.equal(new Set(ids(list)).size, list.length);
    assert.ok(!ids(buildChecklist(trip())).includes("kids-snacks"));
  });

  it("says to check permits instead of stating a rule", () => {
    const permit = buildChecklist(trip({ interests: ["trekking"] })).find((entry) => entry.id === "trek-permits");
    assert.match(permit.label, /check/i);
  });
});
