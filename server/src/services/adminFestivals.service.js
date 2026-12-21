import { Festival } from "../models/index.js";
import { notFound } from "../utils/httpError.js";
import { getPaging, paginationMeta } from "../utils/pagination.js";
import { slugify } from "../utils/slug.js";
import { todayISO } from "./planner/dates.js";
import { applyChanges, persist, regexFor } from "./adminCatalog.service.js";

// Administrators' tools for festivals. They also see hidden (inactive) ones.
// Nothing is deleted: a festival that should not be shown is set to inactive,
// so its dates and sources stay on record.

const OBJECT_ID = /^[a-f0-9]{24}$/i;

async function load(id) {
  const missing = () => notFound("Festival not found.", "FESTIVAL_NOT_FOUND");
  const key = String(id).trim();
  const doc = OBJECT_ID.test(key) ? await Festival.findById(key) : await Festival.findOne({ slug: key.toLowerCase() });
  if (!doc) throw missing();
  return doc;
}

// Approving a date records the day; sending it back to "pending" clears that day.
function stampReviews(occurrences) {
  if (!occurrences) return occurrences;
  return occurrences.map((occurrence) => {
    const next = { ...occurrence };
    if (next.reviewState === "approved") next.reviewedOn = next.reviewedOn || todayISO();
    else delete next.reviewedOn;
    return next;
  });
}

export async function listFestivals(query) {
  const { page, limit, skip } = getPaging(query, 50);

  const filter = {};
  if (query.status) filter.status = query.status;
  if (query.q) filter.$or = [{ name: regexFor(query.q) }, { slug: regexFor(query.q) }];

  const [rows, total] = await Promise.all([
    Festival.find(filter).sort({ name: 1, _id: 1 }).skip(skip).limit(limit),
    Festival.countDocuments(filter),
  ]);
  return { items: rows, meta: paginationMeta(page, limit, total) };
}

export const getFestival = (id) => load(id);

export async function createFestival(body) {
  const doc = new Festival();
  applyChanges(doc, { ...body, slug: body.slug ?? slugify(body.name), occurrences: stampReviews(body.occurrences) ?? [] });
  await persist(doc, "A festival with this name or slug already exists.");
  return doc;
}

export async function updateFestival(id, changes) {
  const doc = await load(id);
  const data = { ...changes };
  if (data.occurrences) data.occurrences = stampReviews(data.occurrences);
  applyChanges(doc, data);
  await persist(doc, "A festival with this name already exists.");
  return doc;
}
