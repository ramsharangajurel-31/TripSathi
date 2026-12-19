import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { deleteAccountBody } from "../src/validators/users.js";

describe("account deletion request", () => {
  it("needs the password and nothing else", () => {
    assert.equal(deleteAccountBody.safeParse({ password: "Test@12345" }).success, true);
    assert.equal(deleteAccountBody.safeParse({}).success, false);
    assert.equal(deleteAccountBody.safeParse({ password: "" }).success, false);
    assert.equal(deleteAccountBody.safeParse({ password: "Test@12345", userId: "someone-else" }).success, false);
  });
});
