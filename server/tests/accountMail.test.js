import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { hashLinkToken, newToken } from "../src/services/accountMail.service.js";
import { forgotPasswordBody, resetPasswordBody, verifyEmailBody } from "../src/validators/auth.js";

describe("emailed link tokens", () => {
  it("are long, URL-safe and different each time", () => {
    const tokens = new Set(Array.from({ length: 40 }, newToken));
    assert.equal(tokens.size, 40);
    for (const token of tokens) assert.match(token, /^[A-Za-z0-9_-]{43}$/);
  });

  it("are stored as a hash that cannot be turned back into the token", () => {
    const token = newToken();
    assert.equal(hashLinkToken(token), hashLinkToken(token));
    assert.match(hashLinkToken(token), /^[a-f0-9]{64}$/);
    assert.ok(!hashLinkToken(token).includes(token));
    assert.notEqual(hashLinkToken(token), hashLinkToken(`${token}x`));
  });
});

describe("the password reset requests", () => {
  const token = "a".repeat(43);

  it("accept a good request", () => {
    assert.equal(forgotPasswordBody.safeParse({ email: "Person@Example.com" }).data.email, "person@example.com");
    assert.equal(resetPasswordBody.safeParse({ token, password: "Newpass123" }).success, true);
    assert.equal(verifyEmailBody.safeParse({ token }).success, true);
  });

  it("refuse a weak password, a short token and extra fields", () => {
    assert.equal(resetPasswordBody.safeParse({ token, password: "short1" }).success, false);
    assert.equal(resetPasswordBody.safeParse({ token, password: "onlyletters" }).success, false);
    assert.equal(resetPasswordBody.safeParse({ token: "abc", password: "Newpass123" }).success, false);
    assert.equal(resetPasswordBody.safeParse({ token, password: "Newpass123", role: "admin" }).success, false);
    assert.equal(forgotPasswordBody.safeParse({ email: "nope" }).success, false);
  });
});
