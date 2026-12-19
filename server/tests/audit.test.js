import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { AuditLog } from "../src/models/index.js";
import { actionForUpdate, diffRecords } from "../src/services/audit.service.js";
import { STALE_DAYS, summarizeQuality } from "../src/services/dataQuality.service.js";
import { errorPaths } from "./fixtures.js";

describe("audit: what changed", () => {
  it("lists only the fields that differ, sorted by name", () => {
    const changes = diffRecords({ name: "A", fees: { nepali: 100, saarc: 500 }, same: 1 }, { name: "B", fees: { nepali: 150, saarc: 500 }, same: 1 });
    assert.deepEqual(changes, [
      { field: "fees.nepali", from: "100", to: "150" },
      { field: "name", from: "A", to: "B" },
    ]);
  });

  it("shows added and removed values as empty on one side", () => {
    assert.deepEqual(diffRecords({}, { status: "active" }), [{ field: "status", from: "", to: "active" }]);
    assert.deepEqual(diffRecords({ status: "active" }, {}), [{ field: "status", from: "active", to: "" }]);
  });

  it("never copies secrets or internal fields", () => {
    const changes = diffRecords(
      { passwordHash: "old", tokenVersion: 1, nameKey: "a", counts: { x: 1 }, updatedAt: "1", id: "1", name: "A" },
      { passwordHash: "new", tokenVersion: 2, nameKey: "b", counts: { x: 2 }, updatedAt: "2", id: "1", name: "B" }
    );
    assert.deepEqual(changes.map((item) => item.field), ["name"]);
  });

  it("shortens long values and caps the list", () => {
    const long = diffRecords({ text: "a" }, { text: "b".repeat(1000) });
    assert.ok(long[0].to.length <= 280);
    assert.ok(long[0].to.endsWith("…"));

    const many = diffRecords({}, Object.fromEntries(Array.from({ length: 50 }, (_, i) => [`f${String(i).padStart(2, "0")}`, "x"])));
    assert.equal(many.length, 31);
    assert.match(many.at(-1).to, /and 20 more changes/);
  });

  it("writes dates and lists as text, and ignores a change from nothing to nothing", () => {
    const changes = diffRecords({ tags: ["a"], when: null }, { tags: ["a", "b"], when: new Date("2026-12-19T00:00:00Z") });
    assert.deepEqual(changes, [
      { field: "tags", from: '["a"]', to: '["a","b"]' },
      { field: "when", from: "", to: "2026-12-19T00:00:00.000Z" },
    ]);
    assert.deepEqual(diffRecords({ a: null }, { a: undefined }), []);
  });

  it("calls an update that makes a record verified a 'verify'", () => {
    assert.equal(actionForUpdate([{ field: "verificationStatus", from: "estimated", to: "verified" }]), "verify");
    assert.equal(actionForUpdate([{ field: "verificationStatus", from: "verified", to: "estimated" }]), "update");
    assert.equal(actionForUpdate([{ field: "name", from: "a", to: "b" }]), "update");
  });
});

describe("audit: the record", () => {
  const valid = () => ({ action: "update", entity: "destination", entityId: "x", label: "Pokhara", changes: [{ field: "name", from: "a", to: "b" }] });

  it("accepts a valid line", async () => {
    assert.deepEqual(await errorPaths(new AuditLog(valid())), []);
  });

  it("only knows the listed actions and entities", async () => {
    assert.ok((await errorPaths(new AuditLog({ ...valid(), action: "hack" }))).includes("action"));
    assert.ok((await errorPaths(new AuditLog({ ...valid(), entity: "secrets" }))).includes("entity"));
  });
});

describe("data quality: the numbers", () => {
  it("counts verified, estimated and the share verified", () => {
    const summary = summarizeQuality([{ _id: "estimated", count: 90 }, { _id: "verified", count: 10 }], 2);
    assert.deepEqual(summary, { total: 100, verified: 10, estimated: 90, stale: 2, verifiedPercent: 10 });
  });

  it("counts a record with no status as estimated, and handles an empty collection", () => {
    assert.deepEqual(summarizeQuality([{ _id: null, count: 3 }]), { total: 3, verified: 0, estimated: 3, stale: 0, verifiedPercent: 0 });
    assert.deepEqual(summarizeQuality([]), { total: 0, verified: 0, estimated: 0, stale: 0, verifiedPercent: 0 });
  });

  it("calls a check stale after a year", () => {
    assert.equal(STALE_DAYS, 365);
  });
});
