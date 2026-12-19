import { Destination, ProtectedArea, RiskProfile, RouteLeg } from "../models/index.js";
import { badRequest, notFound } from "../utils/httpError.js";
import { getPaging, paginationMeta } from "../utils/pagination.js";
import { applyChanges, persist, regexFor } from "./adminCatalog.service.js";

// Administrators' tools for the data that is not destinations, attractions or
// activities: park entry fees and route legs. Like the catalog tools, these
// see hidden (inactive) records too.

const OBJECT_ID = /^[a-f0-9]{24}$/i;

async function requireDestinations(slugs) {
  if (slugs.length === 0) return;
  const found = new Set((await Destination.find({ slug: { $in: slugs } }, "slug").lean()).map((item) => item.slug));
  const unknown = slugs.filter((slug) => !found.has(slug));
  if (unknown.length > 0) {
    throw badRequest(
      `These destinations do not exist: ${unknown.join(", ")}.`,
      unknown.map((slug) => ({ field: "destinations", message: `"${slug}" is not a destination.` })),
      "VALIDATION_ERROR"
    );
  }
}

// Marking a record "verified" records the day it happened, unless a date is given.
function stampVerification(doc, changes) {
  if (changes.verificationStatus === "verified" && !changes.lastVerifiedAt && !doc.lastVerifiedAt) {
    changes.lastVerifiedAt = new Date();
  }
}

function load(Model, label, code) {
  return async (id) => {
    const missing = () => notFound(`${label} not found.`, code);
    if (!OBJECT_ID.test(String(id))) throw missing();
    const doc = await Model.findById(id);
    if (!doc) throw missing();
    return doc;
  };
}

const SORT = { createdAt: -1, _id: -1 };

// ---------- Park entry fees ----------

const loadArea = load(ProtectedArea, "Protected area", "PROTECTED_AREA_NOT_FOUND");

export async function listProtectedAreas(query) {
  const { page, limit, skip } = getPaging(query, 25);

  const filter = {};
  if (query.status) filter.status = query.status;
  if (query.verification) filter.verificationStatus = query.verification;
  if (query.q) filter.$or = [{ name: regexFor(query.q) }, { slug: regexFor(query.q) }];

  const [items, total] = await Promise.all([
    ProtectedArea.find(filter).sort({ name: 1 }).collation({ locale: "en" }).skip(skip).limit(limit),
    ProtectedArea.countDocuments(filter),
  ]);
  return { items, meta: paginationMeta(page, limit, total) };
}

export const getProtectedArea = (id) => loadArea(id);

export async function updateProtectedArea(id, changes) {
  const doc = await loadArea(id);
  if (changes.destinations) await requireDestinations(changes.destinations);

  const { fees, ...rest } = changes;
  stampVerification(doc, rest);
  applyChanges(doc, rest);
  // Fees are changed one nationality at a time, so a partial update keeps the others.
  if (fees) for (const [who, value] of Object.entries(fees)) doc.set(`fees.${who}`, value);

  await persist(doc, "This protected area already exists.");
  return doc;
}

// ---------- Route legs ----------

const loadLeg = load(RouteLeg, "Route leg", "ROUTE_LEG_NOT_FOUND");
const NUMBERS = ["distanceKm", "hours", "fare", "durationMinutes"];

export async function listRouteLegs(query) {
  const { page, limit, skip } = getPaging(query, 25);

  const filter = {};
  if (query.mode) filter.mode = query.mode;
  if (query.status) filter.status = query.status;
  if (query.verification) filter.verificationStatus = query.verification;
  if (query.method) filter.method = query.method;
  if (query.q) filter.$or = [{ from: regexFor(query.q) }, { to: regexFor(query.q) }];

  const [items, total] = await Promise.all([
    RouteLeg.find(filter).sort({ from: 1, to: 1, mode: 1 }).skip(skip).limit(limit),
    RouteLeg.countDocuments(filter),
  ]);
  return { items, meta: paginationMeta(page, limit, total) };
}

export const getRouteLeg = (id) => loadLeg(id);

export async function createRouteLeg(body) {
  const [from, to] = [body.from, body.to].sort(); // stored in alphabetical order
  await requireDestinations([from, to]);

  const doc = new RouteLeg();
  const data = { ...body, from, to, method: "manual", confidence: body.confidence ?? "low" };
  stampVerification(doc, data);
  applyChanges(doc, data);
  await persist(doc, "A leg for this pair and mode already exists.");
  return doc;
}

export async function updateRouteLeg(id, changes) {
  const doc = await loadLeg(id);
  const data = { ...changes };

  // A person has changed the numbers: they no longer come from the seed or OSRM.
  if (NUMBERS.some((key) => key in data)) data.method = "manual";
  stampVerification(doc, data);
  applyChanges(doc, data);

  await persist(doc, "A leg for this pair and mode already exists.");
  return doc;
}

export async function removeRouteLeg(id) {
  const doc = await loadLeg(id);
  await RouteLeg.deleteOne({ _id: doc._id });
  return { id: String(doc._id) };
}

// ---------- Risk profiles ----------

const loadRisk = load(RiskProfile, "Risk profile", "RISK_PROFILE_NOT_FOUND");

export async function listRiskProfiles(query) {
  const { page, limit, skip } = getPaging(query, 25);

  const filter = {};
  if (query.status) filter.status = query.status;
  if (query.verification) filter.verificationStatus = query.verification;
  if (query.q) filter.destination = regexFor(query.q);

  const [items, total] = await Promise.all([
    RiskProfile.find(filter).sort({ destination: 1 }).skip(skip).limit(limit),
    RiskProfile.countDocuments(filter),
  ]);
  return { items, meta: paginationMeta(page, limit, total) };
}

export const getRiskProfile = (id) => loadRisk(id);

export async function updateRiskProfile(id, changes) {
  const doc = await loadRisk(id);
  const data = { ...changes };
  stampVerification(doc, data);
  applyChanges(doc, data);
  await persist(doc, "This risk profile already exists.");
  return doc;
}
