import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { explainAiError } from "../src/utils/aiErrors.js";

describe("explainAiError", () => {
  it("explains each code the server records", () => {
    for (const code of ["AI_KEY_REJECTED", "AI_BUSY", "AI_TIMEOUT", "AI_UNAVAILABLE", "AI_NOT_CONFIGURED"]) {
      const result = explainAiError(code);
      assert.ok(result.meaning.length > 10 && result.action.length > 10, code);
      assert.ok(!result.meaning.includes("Unexpected"), code);
    }
  });

  it("shows an unknown or missing code instead of hiding it", () => {
    assert.match(explainAiError("TypeError").meaning, /TypeError/);
    assert.match(explainAiError(undefined).meaning, /no code/);
  });
});
