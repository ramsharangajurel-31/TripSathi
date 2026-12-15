import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { SHARE_TOKEN, newShareToken } from "../src/services/share.service.js";
import { serializeSharedTrip } from "../src/services/tripSerializer.js";
import { generateTrip } from "../src/services/planner/generator.js";
import { loadSeedCatalog } from "./support/seedCatalog.js";
import { TODAY, validInput } from "./support/plannerInput.js";

describe("share links", () => {
  it("makes long, URL-safe, different tokens", () => {
    const tokens = new Set(Array.from({ length: 50 }, newShareToken));
    assert.equal(tokens.size, 50);
    for (const token of tokens) assert.match(token, SHARE_TOKEN);
  });

  it("does not accept anything else as a token", () => {
    for (const bad of ["", "short", "a".repeat(31), "a".repeat(33), `${"a".repeat(31)}!`, "../etc/passwd"]) {
      assert.equal(SHARE_TOKEN.test(bad), false, bad);
    }
  });

  it("shows the plan and its costs but nothing personal", () => {
    const trip = generateTrip(loadSeedCatalog(), validInput(), { today: TODAY });

    const stored = {
      ...trip,
      user: "0123456789abcdef01234567",
      userId: "0123456789abcdef01234567",
      id: "abcdef0123456789abcdef01",
      notes: "my private note",
      description: "my private description",
      warnings: [{ message: "internal" }],
    };
    const shared = serializeSharedTrip(stored);

    assert.equal(shared.title, trip.title);
    assert.ok(shared.days.length > 0);
    assert.ok(shared.costs.total > 0);

    const text = JSON.stringify(shared);
    for (const secret of ["0123456789abcdef01234567", "abcdef0123456789abcdef01", "my private note", "my private description", "internal"]) {
      assert.ok(!text.includes(secret), secret);
    }
    for (const key of ["user", "userId", "id", "notes", "description", "warnings"]) assert.ok(!(key in shared), key);
  });
});
