import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ProtectedArea } from "../src/models/index.js";
import { errorPaths } from "./fixtures.js";

const valid = () => ({
  name: "Chitwan National Park",
  slug: "chitwan-national-park",
  category: "National Park",
  fees: { nepali: 150, saarc: 1000, foreigner: 2000 },
  destinations: ["chitwan"],
  checkedOn: "2026-12-19",
  dataSource: { name: "Nepal Tourism Board - Park Entry Fees", url: "https://ntb.gov.np/plan-your-trip/before-you-come/park-entry-fees" },
});
const make = (changes = {}) => new ProtectedArea({ ...valid(), ...changes });

describe("ProtectedArea model", () => {
  it("accepts a valid area and applies defaults", async () => {
    const area = make();
    assert.deepEqual(await errorPaths(area), []);
    assert.equal(area.status, "active");
    assert.equal(area.verificationStatus, "estimated");
    assert.equal(area.childFreeBelowAge, 10);
    assert.match(area.vatNote, /exclude VAT/);
  });

  it("needs all three fees as whole, non-negative rupees", async () => {
    assert.deepEqual(await errorPaths(make({ fees: { nepali: 0, saarc: 0, foreigner: 0 } })), []);
    for (const fees of [
      { nepali: 150, saarc: 1000 },
      { nepali: -1, saarc: 1000, foreigner: 2000 },
      { nepali: 150.5, saarc: 1000, foreigner: 2000 },
    ]) {
      assert.ok((await errorPaths(make({ fees }))).some((path) => path.startsWith("fees")), JSON.stringify(fees));
    }
  });

  it("only accepts a clean slug and a real date", async () => {
    assert.ok((await errorPaths(make({ slug: "Bad Slug" }))).includes("slug"));
    assert.ok((await errorPaths(make({ checkedOn: "19/12/2026" }))).includes("checkedOn"));
  });

  it("cannot be 'verified' without a real source and a date", async () => {
    const noDate = await errorPaths(make({ verificationStatus: "verified" }));
    assert.ok(noDate.includes("lastVerifiedAt"));

    const sample = await errorPaths(
      make({ verificationStatus: "verified", lastVerifiedAt: new Date("2026-12-01"), dataSource: {} })
    );
    assert.ok(sample.includes("dataSource.name"));

    const ok = make({
      verificationStatus: "verified",
      lastVerifiedAt: new Date("2026-12-01"),
      dataSource: { name: "DNPWC counter, Bhrikutimandap", url: "https://example.org" },
    });
    assert.deepEqual(await errorPaths(ok), []);
  });
});
