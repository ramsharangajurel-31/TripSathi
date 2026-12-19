import { isDeepStrictEqual } from "node:util";

import { Attraction, Destination, Trip, TripVersion, User } from "../models/index.js";
import { HttpError, badRequest, conflict, notFound } from "../utils/httpError.js";
import { logger } from "../utils/logger.js";
import { getPaging, paginationMeta } from "../utils/pagination.js";
import { ALTERNATIVES_DISCLAIMER, getAlternatives } from "./planner/alternatives.js";
import { loadCatalog } from "./planner/catalogLoader.js";
import { INTENSITY_RULE_TEXT, compareTrips as comparePlans } from "./planner/compare.js";
import { getTripCosts } from "./planner/costs.js";
import { todayISO } from "./planner/dates.js";
import { PLANNER_VERSION, PlanningError, generateTrip } from "./planner/generator.js";
import { getFeasibility } from "./planner/feasibility.js";
import { buildWeatherPlan, proposalToEdit } from "./planner/weather/replan.js";
import { gatherForecasts } from "./weather/tripForecasts.js";
import { optimizeTrip } from "./planner/optimizer.js";
import { ESTIMATE_DISCLAIMER } from "./planner/options.js";
import { SCORE_DISCLAIMER } from "./planner/scoring/index.js";
import { WHAT_IF_DISCLAIMER, getScenarioDefaults, simulateTrip as runSimulation } from "./planner/whatIf.js";
import { describeSimulation, getSensitivity, runScenarioBoard } from "./planner/whatIfExtras.js";
import { notifyBudgetStatus, notifyTripCreated, notifyWhatIfCopy } from "./notifications.service.js";
import { EditError, applyEdit, pickEditable } from "./tripEdit.js";
import { findSharedTripPlain } from "./share.service.js";
import { planToTripData } from "./tripMapper.js";
import { COST_SORTS, TRIP_SORTS, buildTripFilter } from "./tripQuery.js";
import { serializeTripSummary } from "./tripSerializer.js";
import { MAX_VERSIONS, deleteOwnedTrip, findOwnedTrip, findTripFor, recordVersion } from "./tripStore.service.js";

export const MAX_TRIPS_PER_USER = 200;

export { ALTERNATIVES_DISCLAIMER, ESTIMATE_DISCLAIMER, INTENSITY_RULE_TEXT, WHAT_IF_DISCLAIMER };

const versionConflict = (currentVersion) =>
  new HttpError(409, "VERSION_CONFLICT", "This trip was changed elsewhere. Reload it and try again.", { currentVersion });

const validationDetails = (error) =>
  Object.values(error.errors ?? {}).map((item) => ({ field: item.path, message: item.message }));

const toDetails = (errors) => Object.entries(errors).map(([field, message]) => ({ field, message }));

// A PlanningError means the REQUIREMENTS were wrong: that is a 400, with every
// problem listed. Anything else is our bug and is left to become a 500.
function planningFailure(error) {
  if (error instanceof PlanningError) {
    return badRequest("The trip requirements are not valid.", error.details, "VALIDATION_ERROR");
  }
  return error;
}

// The version history is secondary: if writing a snapshot fails, the change
// the user asked for still stands, and the failure is logged, never hidden.
async function recordVersionSafely(trip, reason, editedBy) {
  try {
    await recordVersion(trip, reason, editedBy);
  } catch (error) {
    logger.error({ err: error, tripId: String(trip._id), reason }, "Could not record a trip version");
  }
}

async function assertRoomForTrip(userId) {
  if ((await Trip.countDocuments({ user: userId })) >= MAX_TRIPS_PER_USER) {
    throw conflict(
      `You have reached the limit of ${MAX_TRIPS_PER_USER} trips. Delete one to create another.`,
      "TRIP_LIMIT_REACHED"
    );
  }
}

/**
 * Applies a change to a trip: re-checks it with the model, then writes it in
 * ONE database operation that only matches while the version is still
 * baseVersion, so two requests at the same moment cannot both win.
 *
 *   set     fields to write (the version is raised by one automatically)
 *   unset   fields to remove
 *   reason  recorded in the history ("edited", "regenerated", "restored")
 */
async function commitChange(userId, trip, baseVersion, { set, unset = [] }, reason) {
  trip.set(set);
  for (const path of unset) trip.set(path, undefined);
  trip.version = baseVersion + 1;

  // The model re-checks everything: dates against days, unique ids, limits.
  try {
    await trip.validate();
  } catch (error) {
    if (error.name === "ValidationError") {
      throw badRequest("The changes are not valid.", validationDetails(error), "VALIDATION_ERROR");
    }
    throw error;
  }

  const plain = trip.toObject();
  const fields = { version: plain.version };
  for (const key of Object.keys(set)) fields[key] = plain[key];

  const update = { $set: fields };
  if (unset.length > 0) update.$unset = Object.fromEntries(unset.map((path) => [path, ""]));

  const result = await Trip.updateOne({ _id: trip._id, user: trip.user, version: baseVersion }, update);

  if (result.matchedCount === 0) {
    // Somebody else got there first (or the trip was deleted meanwhile).
    const current = await Trip.findOne({ _id: trip._id, user: trip.user }).select("version").lean();
    if (!current) throw notFound("Trip not found.", "TRIP_NOT_FOUND");
    throw versionConflict(current.version);
  }

  await recordVersionSafely(trip, reason, userId);
  await notifyBudgetStatus(trip.user, trip);
  return trip;
}

// ---------- Create and preview ----------

/** Runs the planner on the requirements and stores the resulting trip. */
export async function createTrip(user, requirements) {
  await assertRoomForTrip(user._id);

  const catalog = await loadCatalog();

  let plan;
  try {
    plan = generateTrip(catalog, requirements);
  } catch (error) {
    throw planningFailure(error);
  }

  // If the planner ever produced a plan the model refuses, that is OUR bug:
  // it is left to surface as a 500, not blamed on the user.
  const trip = await Trip.create(planToTripData(user._id, plan));
  await recordVersionSafely(trip, "created");
  await notifyTripCreated(user._id, trip);
  return trip;
}

/** The plan a trip WOULD get, without storing anything. */
export async function previewTrip(requirements) {
  const catalog = await loadCatalog();

  try {
    return generateTrip(catalog, requirements);
  } catch (error) {
    throw planningFailure(error);
  }
}

/** The plan plus its feasibility and risk report, from one catalog read. Saves nothing. */
export async function previewTripWithFeasibility(requirements) {
  const catalog = await loadCatalog();

  let plan;
  try {
    plan = generateTrip(catalog, requirements);
  } catch (error) {
    throw planningFailure(error);
  }
  return { plan, feasibility: getFeasibility(catalog, plan) };
}

/** Risks, permits and fit for a saved trip. Reads only. */
export async function getTripFeasibility(userId, tripId, request = {}) {
  const trip = await findOwnedTrip(userId, tripId);
  return getFeasibility(await loadCatalog(), trip.toObject(), request);
}

// ---------- Weather check ----------

/** Day ratings and replanning proposals from the forecast. Reads only. */
export async function getTripWeatherPlan(userId, tripId, { now = Date.now(), fetcher } = {}) {
  const trip = (await findOwnedTrip(userId, tripId)).toObject();
  const forecasts = await gatherForecasts(trip, { now, fetcher });
  return { ...buildWeatherPlan(await loadCatalog(), trip, forecasts), tripVersion: trip.version };
}

/**
 * Applies one weather proposal as a normal edit, so it becomes a new version
 * the traveller can restore. The proposal is rebuilt from the latest forecast:
 * one that no longer applies is refused, never guessed at.
 */
export async function applyWeatherProposal(userId, tripId, { baseVersion, proposalId }, { now = Date.now(), fetcher } = {}) {
  const trip = (await findOwnedTrip(userId, tripId)).toObject();
  if (trip.version !== baseVersion) throw versionConflict(trip.version);

  const catalog = await loadCatalog();
  const plan = buildWeatherPlan(catalog, trip, await gatherForecasts(trip, { now, fetcher }));
  const proposal = plan.proposals.find((item) => item.id === proposalId);
  if (!proposal) {
    throw conflict("This suggestion no longer applies. The forecast or the plan has changed.", "PROPOSAL_STALE");
  }

  const days = proposalToEdit(catalog, trip, proposal);
  if (!days) throw conflict("This suggestion no longer applies. The plan has changed.", "PROPOSAL_STALE");

  return updateTrip(userId, tripId, { baseVersion, days });
}

// ---------- Read ----------

export async function listTrips(userId, query, today = todayISO()) {
  const { page, limit, skip } = getPaging(query);
  const filter = buildTripFilter(userId, query, today);
  const total = await Trip.countDocuments(filter);

  let trips;

  if (COST_SORTS.has(query.sort)) {
    const direction = query.sort === "-cost" ? -1 : 1;
    const all = await Trip.find(filter).limit(MAX_TRIPS_PER_USER);

    trips = all
      .map((trip) => ({ trip, total: getTripCosts(trip.toObject()).total }))
      .sort((a, b) => (a.total - b.total || String(a.trip._id).localeCompare(String(b.trip._id))) * direction)
      .slice(skip, skip + limit)
      .map((row) => row.trip);
  } else {
    const sort = query.sort ?? "newest";
    let finder = Trip.find(filter).sort(TRIP_SORTS[sort]).skip(skip).limit(limit);
    if (sort === "title" || sort === "-title") finder = finder.collation({ locale: "en" });
    trips = await finder;
  }

  return { items: trips.map((trip) => serializeTripSummary(trip, today)), meta: paginationMeta(page, limit, total) };
}

export const getTrip = (userId, tripId) => findTripFor(userId, tripId, "view");

// ---------- Edit ----------

/**
 * Edits a trip. `input` holds baseVersion plus the changes (see
 * validators/trips.js).
 */
export async function updateTrip(userId, tripId, input) {
  const { baseVersion, ...edit } = input;

  const trip = await findTripFor(userId, tripId, "edit");
  if (trip.version !== baseVersion) throw versionConflict(trip.version);

  const before = pickEditable(trip.toObject());

  let next;
  try {
    next = applyEdit(trip.toObject(), edit);
  } catch (error) {
    if (error instanceof EditError) throw badRequest("The changes are not valid.", error.details, "VALIDATION_ERROR");
    throw error;
  }

  // Nothing actually changed: no new version.
  if (isDeepStrictEqual(next, before)) return trip;

  return commitChange(userId, trip, baseVersion, { set: { ...next, editedAt: new Date() } }, "edited");
}

export async function setSaved(userId, tripId, saved) {
  const trip = await findOwnedTrip(userId, tripId);

  trip.saved = saved;
  await trip.save(); // only the changed field is written
  return trip;
}

export async function deleteTrip(userId, tripId) {
  await deleteOwnedTrip(userId, tripId);
}

// ---------- Regenerate ----------

/**
 * Rebuilds the plan (days, warnings, metadata) from the trip's own
 * requirements. The title, notes, dates, group and budget stay as they are,
 * and manual edits to the plan are discarded. The "edited" mark is cleared,
 * because the plan is machine-made again.
 */
export async function regenerateTrip(userId, tripId, { baseVersion, fitBudget = true }) {
  const trip = await findOwnedTrip(userId, tripId);
  if (trip.version !== baseVersion) throw versionConflict(trip.version);

  const plain = trip.toObject();
  const catalog = await loadCatalog();

  let plan;
  try {
    plan = generateTrip(
      catalog,
      {
        startingLocation: plain.startingLocation,
        destinationIds: plain.destinationIds,
        departureDate: plain.departureDate,
        returnDate: plain.returnDate,
        adults: plain.travelers.adults,
        children: plain.travelers.children ?? 0,
        budgetTotal: plain.budget.total,
        budgetCategory: plain.budget.category,
        interests: plain.interests,
        preferences: plain.preferences,
        description: plain.description,
        notes: plain.notes,
      },
      // A saved trip may already be under way or finished: its dates are not "in the past".
      { fitBudget, allowPastDates: true }
    );
  } catch (error) {
    throw planningFailure(error);
  }

  return commitChange(
    userId,
    trip,
    baseVersion,
    { set: { days: plan.days, parkFees: plan.parkFees ?? [], warnings: plan.warnings, generationMetadata: plan.generationMetadata }, unset: ["editedAt"] },
    "regenerated"
  );
}

// ---------- What-if ----------

// Loads an owned trip and runs a scenario on it. Values the request leaves out
// keep the trip's own. Invalid values give a 400 with every problem.
async function runScenario(userId, tripId, rawInput) {
  const { priority, ...input } = rawInput;
  const trip = await findOwnedTrip(userId, tripId);
  const plain = trip.toObject();
  const catalog = await loadCatalog();

  const result = runSimulation(catalog, plain, { ...getScenarioDefaults(plain), ...input });
  if (Object.keys(result.errors).length > 0) {
    throw badRequest("The scenario is not valid.", toDetails(result.errors), "VALIDATION_ERROR");
  }
  return { plain, result: { ...result, ...describeSimulation(catalog, plain, result, { priority }) } };
}

/** Up to 4 scenarios side by side. Nothing is saved. */
export async function simulateBoard(userId, tripId, { scenarios, priority }) {
  const plain = (await findOwnedTrip(userId, tripId)).toObject();
  return { ...runScenarioBoard(await loadCatalog(), plain, scenarios, { priority }), disclaimer: WHAT_IF_DISCLAIMER };
}

/** The saved plan at other budgets. Reads only. */
export async function getTripSensitivity(userId, tripId, request = {}) {
  const plain = (await findOwnedTrip(userId, tripId)).toObject();
  return getSensitivity(await loadCatalog(), plain, request);
}

export async function simulate(userId, tripId, input) {
  return (await runScenario(userId, tripId, input)).result;
}

const whatIfTitle = (title) => `${title.replace(/\s*\(what-if\)$/i, "").slice(0, 90).trimEnd()} (what-if)`;

/** Saves a simulation as a NEW trip. The original trip is not touched. */
export async function saveSimulation(user, tripId, input) {
  await assertRoomForTrip(user._id);

  const { plain, result } = await runScenario(user._id, tripId, input);
  if (!result.changed) {
    throw badRequest("Change at least one value before saving a simulation.", [], "NO_CHANGES");
  }

  const plan = {
    ...result.simulated,
    title: whatIfTitle(plain.title),
    warnings: [
      {
        code: "WHAT_IF_COPY",
        message: `Created from a what-if simulation of "${plain.title}". All figures are simulated estimates from sample data.`,
      },
    ],
    generationMetadata: { generator: "what-if", plannerVersion: PLANNER_VERSION, fitBudget: false },
  };

    const created = await Trip.create(planToTripData(user._id, plan, { origin: "what-if" }));
  await recordVersionSafely(created, "created");
  await notifyWhatIfCopy(user._id, created);
  return created;
}

// ---------- Plan again (copy with new dates) ----------

const copyTitle = (title) => `${title.replace(/\s*\(copy\)$/i, "").slice(0, 90).trimEnd()} (copy)`;

/**
 * "Plan again": a NEW trip with the same plan on new dates (the length stays
 * the same). The original, and its checklist, spending and share link, are
 * not copied or touched. Departure cannot be in the past.
 */
export async function duplicateTrip(user, tripId, { departureDate, title }) {
  await assertRoomForTrip(user._id);

  const original = await findOwnedTrip(user._id, tripId);
  return createCopy(user, original.toObject(), { departureDate, title }, { shared: false });
}

/**
 * "Copy this trip" from a share link: the visitor (signed in) gets their own
 * copy on new dates. The owner's private notes and description are not copied.
 */
export async function copySharedTrip(user, token, { departureDate, title }) {
  await assertRoomForTrip(user._id);

  const plain = await findSharedTripPlain(token);
  return createCopy(user, plain, { departureDate, title }, { shared: true });
}

async function createCopy(user, plain, { departureDate, title }, { shared }) {
  if (departureDate < todayISO()) {
    throw badRequest("Choose a departure date that is today or later.", [{ field: "departureDate", message: "The date is in the past." }], "DATE_IN_PAST");
  }

  let moved;
  try {
    moved = applyEdit(plain, { departureDate, title: title ?? copyTitle(plain.title) });
  } catch (error) {
    if (error instanceof EditError) throw badRequest(error.message, error.details, "INVALID_EDIT");
    throw error;
  }

  const plan = {
    ...plain,
    ...moved,
    ...(shared ? { notes: "", description: "" } : {}),
    warnings: [
      ...(plain.warnings ?? []),
      {
        code: "COPIED_TRIP",
        message: `Copied from ${shared ? "a shared trip, " : ""}"${plain.title}" with new dates. Weather, seasons and opening days may differ, so check them again.`,
      },
    ],
  };

  const created = await Trip.create(planToTripData(user._id, plan));
  await recordVersionSafely(created, "created");
  await notifyTripCreated(user._id, created);
  return created;
}

// ---------- Alternatives ----------

/**
 * Suggestions for a trip, plus the active attractions of its destinations
 * (plain listings from the database).
 */
/** The best stay, transport and pace for the trip's budget. Reads only; nothing is saved. */
export async function getTripOptimization(userId, tripId, request = {}) {
  const trip = await findOwnedTrip(userId, tripId);
  return { ...optimizeTrip(await loadCatalog(), trip.toObject(), request), scoreDisclaimer: SCORE_DISCLAIMER };
}

export async function getTripAlternatives(userId, tripId, request = {}) {
  const trip = await findOwnedTrip(userId, tripId);
  const plain = trip.toObject();
  const catalog = await loadCatalog();

  const alternatives = getAlternatives(catalog, plain, request);

  const destinations = await Destination.find({ slug: { $in: plain.destinationIds }, status: "active" })
    .select("slug name")
    .lean();
  const bySlug = new Map(destinations.map((item) => [item.slug, item]));

  const attractionDocs = await Attraction.find({
    destination: { $in: destinations.map((item) => item._id) },
    status: "active",
  })
    .sort({ name: 1, _id: 1 })
    .collation({ locale: "en" })
    .limit(80)
    .lean();

  const attractions = plain.destinationIds
    .filter((slug) => bySlug.has(slug))
    .map((slug) => {
      const destination = bySlug.get(slug);
      return {
        destinationId: slug,
        destinationName: destination.name,
        places: attractionDocs
          .filter((doc) => String(doc.destination) === String(destination._id))
          .map((doc) => ({ id: String(doc._id), name: doc.name, type: doc.type })),
      };
    });

  return { ...alternatives, attractions, disclaimer: ALTERNATIVES_DISCLAIMER };
}

// ---------- Compare ----------

export async function compareOwnedTrips(userId, idA, idB, request = {}) {
  const [a, b] = await Promise.all([findOwnedTrip(userId, idA), findOwnedTrip(userId, idB)]);

  if (String(a._id) === String(b._id)) {
    throw badRequest(
      "Choose two different trips.",
      [{ field: "b", message: "Choose a different trip." }],
      "VALIDATION_ERROR"
    );
  }

  const catalog = await loadCatalog();
  const result = comparePlans(catalog, a.toObject(), b.toObject(), request);

  return {
    ...result,
    a: { id: String(a._id), ...result.a },
    b: { id: String(b._id), ...result.b },
    intensityRule: INTENSITY_RULE_TEXT,
    disclaimer: ESTIMATE_DISCLAIMER,
  };
}

// ---------- Versions ----------

// editedByName is set only when somebody other than the owner made the version.
const versionSummary = (doc, currentVersion, names = new Map()) => ({
  version: doc.version,
  reason: doc.reason,
  ...(doc.editedBy && String(doc.editedBy) !== String(doc.user) && names.has(String(doc.editedBy))
    ? { editedByName: names.get(String(doc.editedBy)) }
    : {}),
  createdAt: doc.createdAt,
  current: doc.version === currentVersion,
  title: doc.snapshot.title,
  departureDate: doc.snapshot.departureDate,
  returnDate: doc.snapshot.returnDate,
  costs: getTripCosts(doc.snapshot),
});

export async function listVersions(userId, tripId) {
  const trip = await findOwnedTrip(userId, tripId);
  const docs = await TripVersion.find({ trip: trip._id, user: userId }).sort({ version: -1 }).lean();

  const others = [...new Set(docs.filter((doc) => doc.editedBy && String(doc.editedBy) !== String(doc.user)).map((doc) => String(doc.editedBy)))];
  const names = new Map(
    (others.length ? await User.find({ _id: { $in: others } }).select("fullName").lean() : []).map((user) => [String(user._id), user.fullName])
  );

  return {
    items: docs.map((doc) => versionSummary(doc, trip.version, names)),
    meta: { currentVersion: trip.version, maxKept: MAX_VERSIONS },
  };
}

async function findVersion(userId, trip, versionNumber) {
  const doc = await TripVersion.findOne({ trip: trip._id, user: userId, version: versionNumber }).lean();
  if (!doc) throw notFound("Version not found.", "VERSION_NOT_FOUND");
  return doc;
}

export async function getVersion(userId, tripId, versionNumber) {
  const trip = await findOwnedTrip(userId, tripId);
  const doc = await findVersion(userId, trip, versionNumber);

  return { ...versionSummary(doc, trip.version), snapshot: doc.snapshot };
}

/**
 * Puts an old snapshot back as a NEW version (history is never rewritten).
 * Restoring what the trip already contains does nothing.
 */
export async function restoreVersion(userId, tripId, versionNumber, baseVersion) {
  const trip = await findOwnedTrip(userId, tripId);
  if (trip.version !== baseVersion) throw versionConflict(trip.version);

  const { snapshot } = await findVersion(userId, trip, versionNumber);

  const next = {
    title: snapshot.title,
    departureDate: snapshot.departureDate,
    returnDate: snapshot.returnDate,
    travelers: { adults: snapshot.travelers.adults, children: snapshot.travelers.children ?? 0 },
    budget: { total: snapshot.budget.total, category: snapshot.budget.category },
    notes: snapshot.notes ?? "",
    days: snapshot.days,
  };

  if (isDeepStrictEqual(next, pickEditable(trip.toObject()))) return trip;

  return commitChange(userId, trip, baseVersion, { set: { ...next, editedAt: new Date() } }, "restored");
}