import assert from "node:assert/strict";
import { describe, it } from "node:test";

import mongoose from "mongoose";

import { Notification } from "../src/models/index.js";
import { errorPaths, findIndex } from "./fixtures.js";

const owner = new mongoose.Types.ObjectId();
const valid = (changes = {}) => ({
  user: owner,
  type: "trip",
  title: "Itinerary ready: Pokhara",
  message: "Review the plan.",
  ...changes,
});
const paths = (changes) => errorPaths(new Notification(valid(changes)));

describe("Notification model", () => {
  it("accepts a valid notification and applies the defaults", async () => {
    const note = new Notification(valid());
    assert.deepEqual(await errorPaths(note), []);
    assert.equal(note.isRead, false);
    assert.equal(note.readAt, undefined);

    assert.equal(new Notification({ user: owner, title: "Welcome!", message: "Hello" }).type, "system");
  });

  it("checks the type, title, message and key", async () => {
    assert.ok((await paths({ type: "spam" })).includes("type"));
    assert.ok((await paths({ title: "ab" })).includes("title"));
    assert.ok((await paths({ title: "x".repeat(141) })).includes("title"));
    assert.deepEqual(await paths({ title: "x".repeat(140) }), []);
    assert.ok((await paths({ message: "" })).includes("message"));
    assert.ok((await paths({ message: "x".repeat(401) })).includes("message"));
    assert.ok((await paths({ dedupeKey: "k".repeat(101) })).includes("dedupeKey"));
    assert.ok((await errorPaths(new Notification({}))).includes("user"));
  });

  it("shows the names the frontend uses, a ready-made link, and hides internal fields", () => {
    const trip = new mongoose.Types.ObjectId();
    const json = new Notification(valid({ trip, dedupeKey: "budget-over:x" })).toJSON();

    assert.equal(typeof json.id, "string");
    assert.equal(json.userId, String(owner));
    assert.equal(json.read, false);
    assert.equal(json.tripId, String(trip));
    assert.equal(json.link, `/dashboard/trips/${trip}`);
    for (const key of ["user", "trip", "isRead", "dedupeKey", "_id", "__v"]) assert.equal(key in json, false, key);

    const bare = new Notification(valid()).toJSON();
    assert.equal(bare.tripId, null);
    assert.equal(bare.link, null);
  });

  it("is indexed by owner, and allows one notification per owner and key", () => {
    assert.ok(findIndex(Notification, (fields) => fields.user === 1 && fields.createdAt === -1));
    assert.ok(findIndex(Notification, (fields) => fields.user === 1 && fields.isRead === 1 && fields.createdAt === -1));

    const unique = findIndex(Notification, (fields) => fields.user === 1 && fields.dedupeKey === 1);
    assert.equal(unique?.options.unique, true);
    assert.deepEqual(unique?.options.partialFilterExpression, { dedupeKey: { $type: "string" } });
  });

  it("the owner cannot be changed after creation", () => {
    assert.equal(Notification.schema.path("user").options.immutable, true);
  });
});