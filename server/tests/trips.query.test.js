import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { COST_SORTS, TRIP_SORTS, buildTripFilter } from "../src/services/tripQuery.js";

const TODAY = "2027-03-10";
const filterFor = (query) => buildTripFilter("owner-1", query, TODAY);

describe("trip list filter", () => {
  it("always contains the owner, and nothing else when no filter is asked for", () => {
    assert.deepEqual(filterFor({}), { user: "owner-1" });
  });

  it("filters by saved and by status, matching the cost model's status rules", () => {
    assert.deepEqual(filterFor({ saved: false }), { user: "owner-1", saved: false });
    assert.deepEqual(filterFor({ status: "upcoming" }), { user: "owner-1", departureDate: { $gt: TODAY } });
    assert.deepEqual(filterFor({ status: "completed" }), { user: "owner-1", returnDate: { $lt: TODAY } });
    assert.deepEqual(filterFor({ status: "ongoing" }), {
      user: "owner-1",
      departureDate: { $lte: TODAY },
      returnDate: { $gte: TODAY },
    });
  });

  it("searches title and destinations literally, and can never drop the owner", () => {
    const filter = filterFor({ q: "a.b", saved: true });

    assert.equal(filter.user, "owner-1");
    assert.equal(filter.saved, true);
    assert.equal(filter.$or.length, 2);
    assert.equal(filter.$or[0].title.source, "a\\.b");
    assert.equal(filter.$or[0].title.flags, "i");
    assert.equal(filter.$or[0].title.test("axb"), false);
    assert.ok(filter.$or[1].destinationIds instanceof RegExp);
  });

  it("knows its sorts", () => {
    assert.deepEqual(Object.keys(TRIP_SORTS), ["newest", "oldest", "departure", "-departure", "title", "-title"]);
    for (const sort of Object.values(TRIP_SORTS)) assert.equal("_id" in sort, true);
    assert.deepEqual([...COST_SORTS], ["cost", "-cost"]);
  });
});