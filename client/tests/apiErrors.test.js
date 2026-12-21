import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { toApiError } from "../src/services/api.js";

describe("toApiError", () => {
  it("uses the server's own message when there is one", () => {
    const result = toApiError({ response: { status: 400, data: { error: { message: "Bad email", code: "VALIDATION" } } } });
    assert.equal(result.message, "Bad email");
  });

  it("says the server is not answering for a 5xx with no message (a stopped API behind the proxy)", () => {
    for (const status of [500, 502, 504]) {
      assert.match(toApiError({ response: { status, data: "" } }).message, /not answering/);
    }
  });

  it("keeps the general message for other errors with no message", () => {
    assert.equal(toApiError({ response: { status: 404, data: {} } }).message, "Something went wrong. Please try again.");
  });
});
