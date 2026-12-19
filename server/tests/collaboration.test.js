import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { COMMENT_MAX_LENGTH, MAX_MEMBERS } from "../src/constants.js";
import { translateMessage } from "../src/i18n/ne.js";
import { Trip, TripComment, TripInvite } from "../src/models/index.js";
import { commentBody, inviteBody, memberRoleBody, tripCommentParams } from "../src/validators/members.js";
import { errorPaths } from "./fixtures.js";

const id = (n) => String(n).padStart(24, "0");

describe("collaboration validation", () => {
  it("cleans the invited address and accepts only the two roles", () => {
    const ok = inviteBody.safeParse({ email: "  Friend@Example.COM ", role: "editor" });
    assert.equal(ok.success, true);
    assert.deepEqual(ok.data, { email: "friend@example.com", role: "editor" });

    assert.equal(inviteBody.safeParse({ email: "friend@example.com", role: "owner" }).success, false);
    assert.equal(inviteBody.safeParse({ email: "not-an-email", role: "viewer" }).success, false);
    assert.equal(inviteBody.safeParse({ email: "a@b.co", role: "viewer", userId: "x" }).success, false);
    assert.equal(memberRoleBody.safeParse({ role: "admin" }).success, false);
  });

  it("trims comments and refuses empty or long ones", () => {
    assert.equal(commentBody.parse({ text: "  Nice plan  " }).text, "Nice plan");
    assert.equal(commentBody.safeParse({ text: "   " }).success, false);
    assert.equal(commentBody.safeParse({ text: "x".repeat(COMMENT_MAX_LENGTH + 1) }).success, false);
    assert.equal(commentBody.safeParse({ text: "x".repeat(COMMENT_MAX_LENGTH) }).success, true);
    assert.equal(commentBody.safeParse({ text: "hi", author: "me" }).success, false);
  });

  it("takes any text as an id so a bad id and an unknown one get the same answer", () => {
    assert.equal(tripCommentParams.safeParse({ id: "abc", commentId: "zzz" }).success, true);
  });
});

describe("collaboration models", () => {
  it("keeps the member list private and limited", async () => {
    assert.equal(Trip.schema.path("members").options.select, false);

    const tooMany = new Trip({ members: Array.from({ length: MAX_MEMBERS + 1 }, (_, n) => ({ user: id(n + 1), role: "viewer" })) });
    assert.ok((await errorPaths(tooMany)).includes("members"));

    const twice = new Trip({ members: [{ user: id(1), role: "viewer" }, { user: id(1), role: "editor" }] });
    assert.ok((await errorPaths(twice)).includes("members"));

    const badRole = new Trip({ members: [{ user: id(1), role: "owner" }] });
    assert.ok((await errorPaths(badRole)).some((path) => path.startsWith("members")));
  });

  it("needs everything on an invitation and a comment", async () => {
    const invite = await errorPaths(new TripInvite({}));
    for (const path of ["trip", "email", "role", "invitedBy", "tripTitle", "inviterName"]) assert.ok(invite.includes(path), path);

    const comment = await errorPaths(new TripComment({ trip: id(1), author: id(2), text: "x".repeat(COMMENT_MAX_LENGTH + 1) }));
    assert.ok(comment.includes("text"));
    assert.deepEqual(await errorPaths(new TripComment({ trip: id(1), author: id(2), text: "ok" })), []);
  });

  it("gives every invitation an expiry date", () => {
    const invite = new TripInvite({ email: "A@B.co" });
    assert.ok(invite.expiresAt > new Date());
    assert.equal(invite.email, "a@b.co");
  });
});

describe("collaboration texts in Nepali", () => {
  it("translates the invitation notifications and keeps names and titles", () => {
    assert.match(translateMessage("Sita invited you to a trip", "ne"), /^Sita ले/);
    assert.match(translateMessage('Open Shared trips to accept or decline "Pokhara weekend".', "ne"), /Pokhara weekend/);
    assert.match(translateMessage("Sita joined your trip", "ne"), /Sita/);
    assert.match(translateMessage("This trip already has the most members allowed (8).", "ne"), /8/);
    assert.equal(translateMessage("Sita joined your trip", "en"), "Sita joined your trip");
  });
});
