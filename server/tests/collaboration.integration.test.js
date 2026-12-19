import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

process.env.NODE_ENV = "test";
process.env.BCRYPT_COST = "4";
process.env.LOG_LEVEL = "silent";

const { env } = await import("../src/config/env.js");
const { createApp } = await import("../src/app.js");
const { disconnectDatabase } = await import("../src/config/db.js");
const { Activity, Destination, RefreshToken, Trip, TripComment, TripInvite, TripVersion, User } = await import("../src/models/index.js");
const { addDays, todayISO } = await import("../src/services/planner/dates.js");
const { generateTrip } = await import("../src/services/planner/generator.js");
const { MAX_TRIPS_PER_USER } = await import("../src/services/trips.service.js");
const { planToTripData } = await import("../src/services/tripMapper.js");
const { clearCollections, connectTestDatabase } = await import("./support/testDb.js");
const { seedTestCatalog } = await import("./support/seedTestCatalog.js");
const { TestClient, listen } = await import("./support/client.js");
const { TODAY, validInput } = await import("./support/plannerInput.js");
const { loadSeedCatalog } = await import("./support/seedCatalog.js");

const PASSWORD = "Test@12345";
const ORIGIN = env.clientOrigins[0];
const HIGH = { limit: 100000 };
const NO_SUCH_TRIP = "0".repeat(24);

// Dates are relative to the real clock, so these tests keep working as time passes.
const departure = () => addDays(todayISO(), 60);
const requirements = (overrides = {}) => ({
  startingLocation: "Kathmandu",
  destinationIds: ["pokhara"],
  departureDate: departure(),
  returnDate: addDays(departure(), 3), // 4 days
  adults: 3,
  children: 0,
  budgetTotal: 45000,
  budgetCategory: "budget",
  interests: ["nature", "adventure", "photography"],
  preferences: { accommodation: "hotel", transport: "tourist-bus", intensity: "moderate", pace: "balanced" },
  ...overrides,
});

// Names may contain letters only, so the number is written in letters (A, B, ... AA).
const letterName = (n) => `Tester ${String.fromCharCode(65 + (n % 26))}${String.fromCharCode(65 + (Math.floor(n / 26) % 26))}`;

describe("sharing a trip with other people", () => {
  let server;
  let base;
  let counter = 0;

  const newClient = () => new TestClient(base, ORIGIN);

  async function signUp() {
    const client = newClient();
    const res = await client.post("/api/auth/register", {
      fullName: letterName(counter + 1),
      email: `person${++counter}@example.com`,
      phone: "9841234567",
      password: PASSWORD,
    });
    assert.equal(res.status, 201, JSON.stringify(res.json));
    return { client, user: res.json.data.user };
  }

  async function createTrip(client, overrides) {
    const res = await client.post("/api/trips", requirements(overrides));
    assert.equal(res.status, 201, JSON.stringify(res.json));
    return res.json.data;
  }

  const findItem = (trip, name) =>
    trip.days.flatMap((day) => Object.values(day.slots).flat()).find((item) => item.name === name);

  before(async () => {
    await connectTestDatabase();
    await clearCollections(User, RefreshToken, Trip, TripVersion, TripInvite, TripComment);
    await seedTestCatalog();

    server = await listen(
      createApp({
        rateLimit: HIGH,
        authLimits: { register: HIGH, login: HIGH, refresh: HIGH, credentials: HIGH, tripCreate: HIGH },
      })
    );
    base = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    server?.close();
    await clearCollections(User, RefreshToken, Trip, TripVersion, TripInvite, TripComment, Activity, Destination);
    await disconnectDatabase();
  });

  const verify = (user) => User.updateOne({ _id: user.id }, { $set: { emailVerifiedAt: new Date() } });

  // An owner with a trip, plus a viewer and an editor who accepted.
  async function group() {
    const owner = await signUp();
    const viewer = await signUp();
    const editor = await signUp();
    const stranger = await signUp();
    await Promise.all([verify(viewer.user), verify(editor.user)]);

    const trip = await createTrip(owner.client);
    for (const [who, role] of [[viewer, "viewer"], [editor, "editor"]]) {
      const sent = await owner.client.post(`/api/trips/${trip.id}/members/invitations`, { email: who.user.email, role });
      assert.equal(sent.status, 201, JSON.stringify(sent.json));
      const mine = (await who.client.get("/api/users/invitations")).json.data.items;
      assert.equal(mine.length, 1);
      const accepted = await who.client.post(`/api/users/invitations/${mine[0].id}/accept`);
      assert.equal(accepted.status, 200, JSON.stringify(accepted.json));
      assert.equal(accepted.json.data.tripId, trip.id);
    }
    return { owner, viewer, editor, stranger, trip };
  }

  it("needs a signed-in user everywhere", async () => {
    const anonymous = newClient();
    for (const [method, path] of [
      ["GET", `/api/trips/${NO_SUCH_TRIP}/members`],
      ["POST", `/api/trips/${NO_SUCH_TRIP}/members/invitations`],
      ["GET", `/api/trips/${NO_SUCH_TRIP}/comments`],
      ["GET", "/api/users/invitations"],
      ["GET", "/api/users/shared-trips"],
    ]) {
      assert.equal((await anonymous.request(method, path)).status, 401, `${method} ${path}`);
    }
  });

  it("invites by email and answers the same whether or not the address has an account", async () => {
    const { client } = await signUp();
    const trip = await createTrip(client);
    const real = await signUp();

    const a = await client.post(`/api/trips/${trip.id}/members/invitations`, { email: real.user.email, role: "viewer" });
    const b = await client.post(`/api/trips/${trip.id}/members/invitations`, { email: "nobody-here@example.com", role: "viewer" });
    assert.equal(a.status, 201);
    assert.equal(b.status, 201);
    assert.deepEqual(Object.keys(a.json.data).sort(), Object.keys(b.json.data).sort());

    const self = await client.post(`/api/trips/${trip.id}/members/invitations`, { email: (await client.get("/api/auth/me")).json.data.user.email, role: "viewer" });
    assert.equal(self.status, 400);
  });

  it("holds an invitation until the email address is confirmed", async () => {
    const owner = await signUp();
    const guest = await signUp();
    const trip = await createTrip(owner.client);
    await owner.client.post(`/api/trips/${trip.id}/members/invitations`, { email: guest.user.email, role: "editor" });

    const before = await guest.client.get("/api/users/invitations");
    assert.equal(before.json.data.needsVerification, true);
    assert.deepEqual(before.json.data.items, []);

    await verify(guest.user);
    const list = (await guest.client.get("/api/users/invitations")).json.data;
    assert.equal(list.items.length, 1);
    assert.equal(list.items[0].tripTitle, trip.title);

    // Somebody else cannot answer it, even with the id.
    const thief = await signUp();
    await verify(thief.user);
    assert.equal((await thief.client.post(`/api/users/invitations/${list.items[0].id}/accept`)).status, 404);
    assert.equal((await thief.client.delete(`/api/users/invitations/${list.items[0].id}`)).status, 404);

    assert.equal((await guest.client.delete(`/api/users/invitations/${list.items[0].id}`)).status, 200);
    assert.deepEqual((await guest.client.get("/api/users/invitations")).json.data.items, []);
  });

  it("refuses to accept before the email is confirmed", async () => {
    const owner = await signUp();
    const guest = await signUp();
    const trip = await createTrip(owner.client);
    await owner.client.post(`/api/trips/${trip.id}/members/invitations`, { email: guest.user.email, role: "viewer" });
    const invite = (await Promise.resolve(await owner.client.get(`/api/trips/${trip.id}/members`))).json.data.invitations[0];
    const res = await guest.client.post(`/api/users/invitations/${invite.id}/accept`);
    assert.equal(res.status, 403);
    assert.equal(res.json.error.code, "EMAIL_NOT_VERIFIED");
  });

  it("lets a viewer read but not change, and an editor change", async () => {
    const { owner, viewer, editor, trip } = await group();

    const read = await viewer.client.get(`/api/trips/${trip.id}`);
    assert.equal(read.status, 200);
    assert.equal(read.json.data.role, "viewer");
    assert.equal((await owner.client.get(`/api/trips/${trip.id}`)).json.data.role, "owner");
    assert.equal((await viewer.client.get(`/api/trips/${trip.id}/checklist`)).status, 200);
    assert.equal((await viewer.client.get(`/api/trips/${trip.id}/expenses`)).status, 200);
    assert.equal((await viewer.client.get(`/api/trips/${trip.id}/readiness`)).status, 200);
    const green = await viewer.client.get(`/api/trips/${trip.id}/sustainability`);
    assert.equal(green.status, 200, JSON.stringify(green.json));
    assert.deepEqual(green.json.data.options.map((option) => option.mode), ["tourist-bus", "private-car", "flight"]);
    assert.ok(green.json.data.current.kgCO2e >= 0);

    const blocked = await viewer.client.patch(`/api/trips/${trip.id}`, { baseVersion: trip.version, title: "Viewer rename" });
    assert.equal(blocked.status, 403);
    assert.equal(blocked.json.error.code, "TRIP_READ_ONLY");
    assert.equal((await viewer.client.put(`/api/trips/${trip.id}/expenses`, { items: [] })).status, 403);
    assert.equal((await viewer.client.delete(`/api/trips/${trip.id}/checklist`)).status, 403);

    const edited = await editor.client.patch(`/api/trips/${trip.id}`, { baseVersion: trip.version, title: "Edited together" });
    assert.equal(edited.status, 200, JSON.stringify(edited.json));
    assert.equal(edited.json.data.title, "Edited together");
    assert.equal(edited.json.data.role, "editor");
    assert.equal(edited.json.data.userId, trip.userId); // still the owner's trip

    const stored = await TripVersion.findOne({ trip: trip.id, version: edited.json.data.version }).lean();
    assert.equal(String(stored.editedBy), editor.user.id);
    assert.equal(String(stored.user), trip.userId);
    assert.equal((await owner.client.get(`/api/trips/${trip.id}`)).json.data.title, "Edited together");

    const history = (await owner.client.get(`/api/trips/${trip.id}/versions`)).json.data;
    assert.equal(history[0].editedByName, editor.user.fullName);
  });

  it("keeps owner-only actions away from members and strangers (404, like a missing trip)", async () => {
    const { viewer, editor, stranger, trip } = await group();
    const base = `/api/trips/${trip.id}`;
    const ownerOnly = [
      ["DELETE", base],
      ["GET", `${base}/share`],
      ["POST", `${base}/share`],
      ["GET", `${base}/versions`],
      ["GET", `${base}/optimize`],
      ["GET", `${base}/alternatives`],
      ["POST", `${base}/duplicate`],
      ["PATCH", `${base}/saved`],
      ["POST", `${base}/members/invitations`],
    ];
    for (const who of [viewer, editor]) {
      for (const [method, path] of ownerOnly) {
        const res = await who.client.request(method, path);
        assert.ok([400, 404].includes(res.status), `${method} ${path} gave ${res.status}`);
        assert.notEqual(res.status, 200);
      }
      assert.equal((await who.client.delete(`${base}/members/${NO_SUCH_TRIP}`)).status, 404);
      assert.equal((await who.client.patch(`${base}/members/${NO_SUCH_TRIP}`, { role: "editor" })).status, 404);
    }
    assert.ok(await Trip.exists({ _id: trip.id }), "the trip still exists");

    for (const path of [base, `${base}/checklist`, `${base}/expenses`, `${base}/members`, `${base}/comments`, `${base}/sustainability`]) {
      assert.equal((await stranger.client.get(path)).status, 404, path);
    }
    assert.equal((await stranger.client.patch(base, { baseVersion: trip.version, title: "Stranger" })).status, 404);
    assert.deepEqual((await stranger.client.get("/api/users/shared-trips")).json.data.items, []);
  });

  it("shows the member list, with ids and invitations only to the owner", async () => {
    const { owner, viewer, trip } = await group();
    await owner.client.post(`/api/trips/${trip.id}/members/invitations`, { email: "later@example.com", role: "viewer" });

    const forOwner = (await owner.client.get(`/api/trips/${trip.id}/members`)).json.data;
    assert.equal(forOwner.role, "owner");
    assert.equal(forOwner.members.length, 2);
    assert.ok(forOwner.members.every((member) => typeof member.userId === "string"));
    assert.equal(forOwner.invitations.length, 1);
    assert.equal(forOwner.invitations[0].email, "later@example.com");

    const forViewer = (await viewer.client.get(`/api/trips/${trip.id}/members`)).json.data;
    assert.equal(forViewer.role, "viewer");
    assert.equal(forViewer.members.length, 2);
    assert.ok(forViewer.members.every((member) => !("userId" in member)));
    assert.ok(!("invitations" in forViewer));
    assert.ok(forViewer.members.some((member) => member.you));
    assert.ok(!JSON.stringify(forViewer).includes("@"), "no email address is shown to a member");
  });

  it("lists shared trips for the member", async () => {
    const { viewer, trip } = await group();
    const items = (await viewer.client.get("/api/users/shared-trips")).json.data.items;
    assert.equal(items.length, 1);
    assert.equal(items[0].id, trip.id);
    assert.equal(items[0].role, "viewer");
    assert.ok(items[0].ownerName);
    assert.ok(!("days" in items[0]) && !("notes" in items[0]));
  });

  it("lets the owner change a role or remove a member, and a member leave", async () => {
    const { owner, viewer, editor, trip } = await group();
    const base = `/api/trips/${trip.id}`;
    const members = (await owner.client.get(`${base}/members`)).json.data.members;
    const viewerId = members.find((member) => member.role === "viewer").userId;
    const editorId = members.find((member) => member.role === "editor").userId;

    assert.equal((await owner.client.patch(`${base}/members/${viewerId}`, { role: "editor" })).status, 200);
    assert.equal((await viewer.client.get(base)).json.data.role, "editor");

    assert.equal((await owner.client.delete(`${base}/members/${editorId}`)).status, 200);
    assert.equal((await editor.client.get(base)).status, 404);

    assert.equal((await viewer.client.delete(`${base}/members/me`)).status, 200);
    assert.equal((await viewer.client.get(base)).status, 404);

    assert.equal((await owner.client.delete(`${base}/members/me`)).status, 400);
  });

  it("cancels an invitation, and stops at the member limit", async () => {
    const { client } = await signUp();
    const trip = await createTrip(client);
    const base = `/api/trips/${trip.id}`;
    await client.post(`${base}/members/invitations`, { email: "wait@example.com", role: "viewer" });
    const invite = (await client.get(`${base}/members`)).json.data.invitations[0];
    assert.equal((await client.delete(`${base}/members/invitations/${invite.id}`)).status, 200);
    assert.equal((await client.get(`${base}/members`)).json.data.invitations.length, 0);
    assert.equal((await client.delete(`${base}/members/invitations/${invite.id}`)).status, 404);

    const fake = Array.from({ length: 8 }, (_, n) => ({ user: `0000000000000000000000${String(n).padStart(2, "0")}`, role: "viewer" }));
    await Trip.updateOne({ _id: trip.id }, { $set: { members: fake } }, { timestamps: false });
    const full = await client.post(`${base}/members/invitations`, { email: "ninth@example.com", role: "viewer" });
    assert.equal(full.status, 400);
    assert.equal(full.json.error.code, "TRIP_FULL");
  });

  it("lets every member comment, and deletes only your own (the owner can delete any)", async () => {
    const { owner, viewer, editor, stranger, trip } = await group();
    const base = `/api/trips/${trip.id}/comments`;

    const posted = await viewer.client.post(base, { text: "  Can we add a lake visit?  " });
    assert.equal(posted.status, 201, JSON.stringify(posted.json));
    assert.equal(posted.json.data.text, "Can we add a lake visit?");
    assert.equal(posted.json.data.mine, true);

    assert.equal((await viewer.client.post(base, { text: "   " })).status, 400);
    assert.equal((await viewer.client.post(base, { text: "x".repeat(501) })).status, 400);
    assert.equal((await stranger.client.post(base, { text: "hello" })).status, 404);

    const seenByOwner = (await owner.client.get(base)).json.data.items;
    assert.equal(seenByOwner.length, 1);
    assert.equal(seenByOwner[0].mine, false);
    assert.equal(seenByOwner[0].canDelete, true);
    const seenByEditor = (await editor.client.get(base)).json.data.items;
    assert.equal(seenByEditor[0].canDelete, false);

    const id = posted.json.data.id;
    assert.equal((await editor.client.delete(`${base}/${id}`)).status, 404);
    assert.equal((await owner.client.delete(`${base}/${id}`)).status, 200);

    const again = (await viewer.client.post(base, { text: "Second" })).json.data;
    assert.equal((await viewer.client.delete(`${base}/${again.id}`)).status, 200);
  });

  it("removes a member from everything when their account is deleted, and the data export lists their comments", async () => {
    const { owner, viewer, trip } = await group();
    await viewer.client.post(`/api/trips/${trip.id}/comments`, { text: "I wrote this" });

    const exported = (await viewer.client.get("/api/users/me/export")).json.data;
    assert.deepEqual(exported.comments.map((comment) => comment.text), ["I wrote this"]);

    const deleted = await viewer.client.request("DELETE", "/api/users/me", { body: { password: PASSWORD } });
    assert.equal(deleted.status, 200, JSON.stringify(deleted.json));

    const members = (await owner.client.get(`/api/trips/${trip.id}/members`)).json.data.members;
    assert.deepEqual(members.map((member) => member.role), ["editor"]);
    assert.equal((await owner.client.get(`/api/trips/${trip.id}/comments`)).json.data.items.length, 0);
  });

  it("deletes the invitations, comments and member list with the trip", async () => {
    const { owner, trip } = await group();
    await owner.client.post(`/api/trips/${trip.id}/comments`, { text: "Bye" });
    await owner.client.post(`/api/trips/${trip.id}/members/invitations`, { email: "x@example.com", role: "viewer" });

    assert.equal((await owner.client.delete(`/api/trips/${trip.id}`)).status, 200);
    assert.equal(await TripComment.countDocuments({ trip: trip.id }), 0);
    assert.equal(await TripInvite.countDocuments({ trip: trip.id }), 0);
  });
});
