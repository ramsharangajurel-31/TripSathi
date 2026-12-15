import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";

process.env.NODE_ENV = "test";
process.env.BCRYPT_COST = "4";
process.env.LOG_LEVEL = "silent";

const { env } = await import("../src/config/env.js");
const { createApp } = await import("../src/app.js");
const { disconnectDatabase } = await import("../src/config/db.js");
const { RefreshToken, User } = await import("../src/models/index.js");
const { clearOutbox, getOutbox } = await import("../src/services/mailer.js");
const { clearCollections, connectTestDatabase } = await import("./support/testDb.js");
const { TestClient, listen } = await import("./support/client.js");

const PASSWORD = "Test@12345";
let counter = 0;

describe("forgot password and email verification", () => {
  let server;
  let base;

  const newClient = () => new TestClient(base, env.clientOrigins[0]);
  const post = (client, path, body) => client.request("POST", path, { body });
  const tokenIn = (message) => new URL(message.text.match(/https?:\/\/\S+/)[0]).searchParams.get("token");
  const lastMailTo = (email) => [...getOutbox()].reverse().find((message) => message.to === email);

  async function signUp() {
    const client = newClient();
    const email = `mail${++counter}@example.com`;
    const res = await post(client, "/api/auth/register", { fullName: "Mail Person", email, phone: "9841234567", password: PASSWORD });
    assert.equal(res.status, 201, JSON.stringify(res.json));
    return { client, email };
  }

  before(async () => {
    await connectTestDatabase();
    await clearCollections(User, RefreshToken);
    server = await listen(
      createApp({
        rateLimit: { limit: 100000 },
        authLimits: {
          register: { limit: 100000 },
          login: { limit: 100000 },
          refresh: { limit: 100000 },
          credentials: { limit: 100000 },
          mail: { limit: 100000 },
        },
      })
    );
    base = `http://127.0.0.1:${server.address().port}`;
  });

  beforeEach(() => clearOutbox());

  after(async () => {
    server?.close();
    await clearCollections(User, RefreshToken);
    await disconnectDatabase();
  });

  it("resets a password from the emailed link, once, and signs out other sessions", async () => {
    const { client, email } = await signUp();
    clearOutbox();

    const ask = await post(newClient(), "/api/auth/forgot-password", { email });
    assert.equal(ask.status, 200);
    const mail = lastMailTo(email);
    assert.ok(mail, "an email was sent");
    const token = tokenIn(mail);

    const reset = await post(newClient(), "/api/auth/reset-password", { token, password: "Brandnew123" });
    assert.equal(reset.status, 200, JSON.stringify(reset.json));

    // the old session is over, the old password no longer works, the new one does
    assert.equal((await client.get("/api/auth/me")).status, 401);
    assert.equal((await post(newClient(), "/api/auth/login", { email, password: PASSWORD })).status, 401);
    assert.equal((await post(newClient(), "/api/auth/login", { email, password: "Brandnew123" })).status, 200);

    // the link works once
    const again = await post(newClient(), "/api/auth/reset-password", { token, password: "Another123" });
    assert.equal(again.status, 400);
    assert.equal(again.json.error.code, "RESET_LINK_INVALID");
  });

  it("gives the same answer for an unknown email, and sends nothing", async () => {
    const known = await signUp();
    clearOutbox();

    const a = await post(newClient(), "/api/auth/forgot-password", { email: known.email });
    const b = await post(newClient(), "/api/auth/forgot-password", { email: "nobody@example.com" });
    assert.equal(a.status, 200);
    assert.equal(b.status, 200);
    assert.deepEqual(a.json, b.json);
    assert.equal(getOutbox().filter((message) => message.to === "nobody@example.com").length, 0);
  });

  it("does not send a second reset email within a minute", async () => {
    const { email } = await signUp();
    clearOutbox();

    await post(newClient(), "/api/auth/forgot-password", { email });
    await post(newClient(), "/api/auth/forgot-password", { email });
    assert.equal(getOutbox().filter((message) => message.to === email).length, 1);
  });

  it("refuses a made-up token, a weak new password and a stored token's hash", async () => {
    const { email } = await signUp();
    clearOutbox();
    await post(newClient(), "/api/auth/forgot-password", { email });
    const token = tokenIn(lastMailTo(email));

    assert.equal((await post(newClient(), "/api/auth/reset-password", { token: "x".repeat(43), password: "Brandnew123" })).status, 400);
    assert.equal((await post(newClient(), "/api/auth/reset-password", { token, password: "weak" })).status, 400);

    const stored = await User.findOne({ email }).select("+passwordReset").lean();
    assert.ok(stored.passwordReset.tokenHash);
    assert.notEqual(stored.passwordReset.tokenHash, token);
    assert.equal((await post(newClient(), "/api/auth/reset-password", { token: stored.passwordReset.tokenHash, password: "Brandnew123" })).status, 400);
  });

  it("ends an expired link", async () => {
    const { email } = await signUp();
    clearOutbox();
    await post(newClient(), "/api/auth/forgot-password", { email });
    const token = tokenIn(lastMailTo(email));

    await User.updateOne({ email }, { "passwordReset.expiresAt": new Date(Date.now() - 1000) });
    assert.equal((await post(newClient(), "/api/auth/reset-password", { token, password: "Brandnew123" })).status, 400);
  });

  it("sends a verification email at sign-up, and confirms the address from its link", async () => {
    const { client, email } = await signUp();
    const mail = lastMailTo(email);
    assert.ok(mail && /Confirm your email/.test(mail.subject));

    assert.equal((await client.get("/api/auth/me")).json.data.user.emailVerifiedAt, undefined);

    const confirm = await post(newClient(), "/api/auth/verify-email", { token: tokenIn(mail) });
    assert.equal(confirm.status, 200, JSON.stringify(confirm.json));
    assert.ok((await client.get("/api/auth/me")).json.data.user.emailVerifiedAt);

    assert.equal((await post(newClient(), "/api/auth/verify-email", { token: tokenIn(mail) })).status, 400);
  });

  it("lets a signed-in user ask for the verification email again, but not twice in a minute", async () => {
    const { client, email } = await signUp();
    // The sign-up email counts as "just sent".
    const first = await post(client, "/api/auth/resend-verification");
    assert.equal(first.status, 200);
    assert.equal(first.json.data.sent, false);

    await User.updateOne({ email }, { "emailVerification.sentAt": new Date(Date.now() - 2 * 60_000) });
    clearOutbox();
    const second = await post(client, "/api/auth/resend-verification");
    assert.equal(second.json.data.sent, true);
    assert.equal(getOutbox().filter((message) => message.to === email).length, 1);

    assert.equal((await post(newClient(), "/api/auth/resend-verification")).status, 401);
  });

  it("marks a new address as not confirmed and sends it a link", async () => {
    const { client, email } = await signUp();
    await post(newClient(), "/api/auth/verify-email", { token: tokenIn(lastMailTo(email)) });
    assert.ok((await client.get("/api/auth/me")).json.data.user.emailVerifiedAt);

    clearOutbox();
    const newEmail = `moved${++counter}@example.com`;
    const changed = await client.request("PATCH", "/api/users/profile", { body: { email: newEmail, currentPassword: PASSWORD } });
    assert.equal(changed.status, 200, JSON.stringify(changed.json));
    assert.equal((await client.get("/api/auth/me")).json.data.user.emailVerifiedAt, undefined);
    assert.ok(lastMailTo(newEmail));
  });
});
