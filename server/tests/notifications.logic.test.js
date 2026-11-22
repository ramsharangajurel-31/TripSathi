import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { budgetAlertKey, buildNotificationFilter } from "../src/services/notifications.service.js";
import { notificationIdParams, notificationListQuery } from "../src/validators/notifications.js";

describe("notification list filter", () => {
  it("always contains the owner, and nothing else when no filter is asked for", () => {
    assert.deepEqual(buildNotificationFilter("owner-1", {}), { user: "owner-1" });
  });

  it("filters by read state and type, and maps 'read' to the stored field", () => {
    assert.deepEqual(buildNotificationFilter("owner-1", { read: false, type: "budget" }), {
      user: "owner-1",
      isRead: false,
      type: "budget",
    });
    assert.deepEqual(buildNotificationFilter("owner-1", { read: true }), { user: "owner-1", isRead: true });
  });

  it("makes one alert key per trip", () => {
    assert.equal(budgetAlertKey("abc"), "budget-over:abc");
    assert.notEqual(budgetAlertKey("abc"), budgetAlertKey("abd"));
  });
});

describe("notification input", () => {
  it("accepts the list filters and nothing else", () => {
    const good = notificationListQuery.safeParse({ read: "false", type: "trip", page: "2", limit: "5" });
    assert.equal(good.success, true);
    assert.equal(good.data.read, false);

    for (const bad of [{ read: "maybe" }, { type: "spam" }, { limit: "1000" }, { user: "x" }, { page: "0" }]) {
      assert.equal(notificationListQuery.safeParse(bad).success, false, JSON.stringify(bad));
    }
  });

  it("accepts any text as an id (the service answers 404)", () => {
    assert.equal(notificationIdParams.safeParse({ id: "not-an-id" }).success, true);
    assert.equal(notificationIdParams.safeParse({ id: "" }).success, false);
    assert.equal(notificationIdParams.safeParse({ id: "x".repeat(101) }).success, false);
  });
});