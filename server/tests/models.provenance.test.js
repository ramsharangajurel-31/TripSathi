import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { Destination } from "../src/models/index.js";
import { errorPaths, validDestination } from "./fixtures.js";

const make = (changes = {}) => new Destination({ ...validDestination(), ...changes });
const hasPath = (paths, name) => paths.some((path) => path === name || path.startsWith(`${name}.`));
const REAL_SOURCE = { name: "Nepal Tourism Board tariff notice", url: "https://example.org/tariff" };

describe("optional provenance fields", () => {
  it("are all empty by default, so a sample record stays a plain estimate", async () => {
    const destination = make();
    assert.deepEqual(await errorPaths(destination), []);
    for (const field of ["sourceType", "validFrom", "validUntil", "confidence", "reviewedBy", "reviewedAt"]) {
      assert.equal(destination[field], undefined, field);
    }
    assert.equal(destination.verificationStatus, "estimated");
  });

  it("accept a source type, confidence, reviewer and valid dates", async () => {
    const destination = make({
      sourceType: "market-estimate",
      confidence: "medium",
      reviewedBy: "Data team",
      reviewedAt: new Date("2026-12-01"),
      validFrom: new Date("2026-10-01"),
      validUntil: new Date("2027-09-30"),
    });
    assert.deepEqual(await errorPaths(destination), []);
  });

  it("reject an unknown source type or confidence", async () => {
    const paths = await errorPaths(make({ sourceType: "rumour", confidence: "certain" }));
    assert.ok(hasPath(paths, "sourceType"));
    assert.ok(hasPath(paths, "confidence"));
  });

  it("reject a valid-until date before the valid-from date", async () => {
    const paths = await errorPaths(make({ validFrom: new Date("2027-01-10"), validUntil: new Date("2027-01-09") }));
    assert.ok(hasPath(paths, "validUntil"));
  });

  it("reject a review date in the future", async () => {
    const paths = await errorPaths(make({ reviewedAt: new Date(Date.now() + 7 * 24 * 3600 * 1000) }));
    assert.ok(hasPath(paths, "reviewedAt"));
  });

  it("need a real source name and a check date for 'official' and 'provider-confirmed'", async () => {
    for (const sourceType of ["official", "provider-confirmed"]) {
      const bare = await errorPaths(make({ sourceType }));
      assert.ok(hasPath(bare, "dataSource.name"), `${sourceType}: source name`);
      assert.ok(hasPath(bare, "lastVerifiedAt"), `${sourceType}: check date`);

      const complete = make({ sourceType, dataSource: REAL_SOURCE, lastVerifiedAt: new Date("2026-12-01") });
      assert.deepEqual(await errorPaths(complete), [], sourceType);
    }
  });

  it("do not ask for a source name when the type is only an estimate or dynamic", async () => {
    for (const sourceType of ["market-estimate", "dynamic"]) {
      assert.deepEqual(await errorPaths(make({ sourceType })), [], sourceType);
    }
  });
});
