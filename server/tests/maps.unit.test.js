import assert from "node:assert/strict";
import { describe, it } from "node:test";

process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "silent";

const { haversineKm } = await import("../src/services/maps/routing.service.js");
const { routeQuery } = await import("../src/validators/maps.js");

describe("straight-line distance", () => {
  it("is about 142 km from Kathmandu to Pokhara, and 0 for the same place", () => {
    const kathmandu = { latitude: 27.7172, longitude: 85.324 };
    const pokhara = { latitude: 28.2096, longitude: 83.9856 };

    const km = haversineKm(kathmandu, pokhara);
    assert.ok(km > 135 && km < 150, String(km));
    assert.equal(haversineKm(kathmandu, kathmandu), 0);
    assert.equal(Math.round(haversineKm(kathmandu, pokhara)), Math.round(haversineKm(pokhara, kathmandu)));
  });
});

describe("route input", () => {
  it("reads a list of slugs in order, in lower case", () => {
    const result = routeQuery.safeParse({ stops: "Kathmandu,pokhara,everest-region" });
    assert.equal(result.success, true);
    assert.deepEqual(result.data.stops, ["kathmandu", "pokhara", "everest-region"]);
  });

  it("accepts a single place", () => {
    assert.deepEqual(routeQuery.safeParse({ stops: "pokhara" }).data.stops, ["pokhara"]);
  });

  it("rejects empty, malformed, repeated, too many and unknown parameters", () => {
    for (const bad of [
      { stops: "" },
      { stops: "pokhara," },
      { stops: "pokhara,,chitwan" },
      { stops: "pokhara chitwan" },
      { stops: "pokhara,pokhara" },
      { stops: "a,b,c,d,e,f,g,h,i,j,k" },
      { stops: "../etc" },
      {},
      { stops: "pokhara", extra: "1" },
    ]) {
      assert.equal(routeQuery.safeParse(bad).success, false, JSON.stringify(bad));
    }
  });
});
