import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "silent";

const { disconnectDatabase } = await import("../src/config/db.js");
const { Trip, TripVersion, User } = await import("../src/models/index.js");
const { getTripCosts } = await import("../src/services/planner/costs.js");
const { generateTrip } = await import("../src/services/planner/generator.js");
const { MAX_VERSIONS, deleteOwnedTrip, findOwnedTrip, recordVersion } =
  await import("../src/services/tripStore.service.js");
const { planToTripData } = await import("../src/services/tripMapper.js");
const { clearCollections, connectTestDatabase } = await import("./support/testDb.js");
const { validUser } = await import("./fixtures.js");
const { TODAY, validInput } = await import("./support/plannerInput.js");
const { loadSeedCatalog } = await import("./support/seedCatalog.js");

const catalog = loadSeedCatalog();
const plan = generateTrip(catalog, validInput(), { today: TODAY });
const isNotFound = (error) => error.status === 404 && error.code === "TRIP_NOT_FOUND";

describe("trip storage against a real database", () => {
  let alice;
  let bob;

  const newTrip = (owner, changes = {}) =>
    Trip.create({ ...JSON.parse(JSON.stringify(planToTripData(owner._id, plan))), ...changes });

  before(async () => {
    await connectTestDatabase();
    await clearCollections(User, Trip, TripVersion);

    alice = await User.create({ ...validUser(), email: "alice@example.com" });
    bob = await User.create({ ...validUser(), email: "bob@example.com" });
  });

  after(async () => {
    await clearCollections(User, Trip, TripVersion);
    await disconnectDatabase();
  });

  it("only the owner can open a trip; everything else gets the same 404", async () => {
    const trip = await newTrip(alice);
    const id = String(trip._id);

    const found = await findOwnedTrip(alice._id, id);
    assert.equal(String(found._id), id);

    const answers = [];
    for (const [owner, tripId] of [
      [bob._id, id], // someone else's trip
      [alice._id, "0".repeat(24)], // an id that does not exist
      [alice._id, "not-an-id"], // not even an id
      [alice._id, undefined],
    ]) {
      await assert.rejects(() => findOwnedTrip(owner, tripId), (error) => {
        answers.push([error.status, error.code, error.message]);
        return isNotFound(error);
      });
    }
    assert.equal(new Set(answers.map(String)).size, 1, "all four answers must be identical");
  });

  it("refuses to look anything up without an owner", async () => {
    const trip = await newTrip(alice);

    for (const owner of [undefined, null, ""]) {
      await assert.rejects(
        () => findOwnedTrip(owner, String(trip._id)),
        (error) => error.status === 401 && error.code === "NOT_AUTHENTICATED"
      );
    }
  });

  it("a stored trip keeps its verified cost after a database round trip", async () => {
    const trip = await newTrip(alice);
    const loaded = await findOwnedTrip(alice._id, String(trip._id));

    const costs = getTripCosts(loaded.toObject());
    assert.equal(costs.total, 36225);
    assert.equal(costs.remaining, 8775);
    assert.equal(loaded.days.length, 4);
    assert.ok(!loaded.days[3].accommodation, "the last day has no overnight stay");
    assert.equal(loaded.toJSON().generationNotes.length, 0);
  });

  it("records versions as snapshots", async () => {
    const trip = await newTrip(alice);

    await recordVersion(trip, "created");
    trip.version = 2;
    trip.title = "Renamed trip";
    await trip.save();
    await recordVersion(trip, "edited");

    const versions = await TripVersion.find({ trip: trip._id }).sort({ version: 1 }).lean();
    assert.deepEqual(versions.map((item) => [item.version, item.reason]), [[1, "created"], [2, "edited"]]);
    assert.equal(versions[0].snapshot.title, "4-day Pokhara trip");
    assert.equal(versions[1].snapshot.title, "Renamed trip");
    assert.equal(versions[1].snapshot.days.length, 4);
    assert.equal(versions[1].snapshot.budget.total, 45000);
    assert.equal(String(versions[1].user), String(alice._id));
  });

  it("keeps only the newest versions of a trip, and leaves other trips alone", async () => {
    const busy = await newTrip(alice);
    const quiet = await newTrip(alice);

    await recordVersion(quiet, "created");
    for (let version = 1; version <= MAX_VERSIONS + 5; version += 1) {
      busy.version = version;
      await recordVersion(busy, "edited");
    }

    assert.equal(await TripVersion.countDocuments({ trip: busy._id }), MAX_VERSIONS);
    const oldest = await TripVersion.findOne({ trip: busy._id }).sort({ version: 1 }).lean();
    assert.equal(oldest.version, 6);
    assert.equal(await TripVersion.countDocuments({ trip: quiet._id }), 1);
  });

  it("one snapshot per version number: the database refuses a duplicate", async () => {
    const trip = await newTrip(alice);

    await recordVersion(trip, "created");
    await assert.rejects(() => recordVersion(trip, "edited"), (error) => error.code === 11000);
  });

  it("only the owner can delete a trip, and its history goes with it", async () => {
    const trip = await newTrip(alice);
    await recordVersion(trip, "created");
    const id = String(trip._id);

    await assert.rejects(() => deleteOwnedTrip(bob._id, id), isNotFound);
    assert.equal(await Trip.countDocuments({ _id: trip._id }), 1);
    assert.equal(await TripVersion.countDocuments({ trip: trip._id }), 1);

    await deleteOwnedTrip(alice._id, id);
    assert.equal(await Trip.countDocuments({ _id: trip._id }), 0);
    assert.equal(await TripVersion.countDocuments({ trip: trip._id }), 0);
    await assert.rejects(() => deleteOwnedTrip(alice._id, id), isNotFound); // already gone
  });
});