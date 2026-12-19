import { Activity, Attraction, Destination } from "../models/index.js";
import { badRequest, conflict, notFound } from "../utils/httpError.js";
import { getPaging, paginationMeta } from "../utils/pagination.js";
import { escapeRegex } from "../utils/regex.js";
import { slugify } from "../utils/slug.js";

// Catalog management for administrators. Unlike the public catalog, these
// functions see HIDDEN (inactive) records too.
//
// Edits load the document, change it and call save(): the models fill in
// `nameKey` and check the data-quality rules in hooks that findOneAndUpdate
// would skip.

const OBJECT_ID = /^[a-f0-9]{24}$/i;
const SORTS = { name: { name: 1 }, "-name": { name: -1 }, createdAt: { createdAt: 1 }, "-createdAt": { createdAt: -1 } };
const WITH_DESTINATION = "name slug status";

// Fields where `null` means "remove the value".
const CLEARABLE = ["location", "rating", "lastVerifiedAt", "entryFee", "visitDurationHours"];

// The key of each error is the full path ("location.coordinates"); the error's
// own `path` can be just the last part for nested fields.
const validationDetails = (error) =>
  Object.entries(error.errors ?? {}).map(([field, item]) => ({ field, message: item.message }));

export async function persist(doc, duplicateMessage) {
  try {
    await doc.save();
  } catch (error) {
    if (error?.name === "ValidationError") {
      throw badRequest("The data is not valid.", validationDetails(error), "VALIDATION_ERROR");
    }
    if (error?.code === 11000) throw conflict(duplicateMessage, "DUPLICATE");
    throw error;
  }
  return doc;
}

export function applyChanges(doc, changes) {
  for (const [key, value] of Object.entries(changes)) {
    const clear = value === null && CLEARABLE.includes(key);
    // entryFee null is a real value ("unknown"), so it is kept as null.
    if (clear && key !== "entryFee") doc.set(key, undefined);
    else doc.set(key, value);
  }
}

export const regexFor = (q) => new RegExp(escapeRegex(q), "i");

/** A destination by slug or id, whatever its status. */
export async function findDestination(idOrSlug) {
  const key = String(idOrSlug).trim();
  const destination = OBJECT_ID.test(key)
    ? await Destination.findById(key)
    : await Destination.findOne({ slug: key.toLowerCase() });

  if (!destination) throw notFound("Destination not found.", "DESTINATION_NOT_FOUND");
  return destination;
}

async function countsByDestination(ids) {
  const group = [{ $match: { destination: { $in: ids } } }, { $group: { _id: "$destination", count: { $sum: 1 } } }];
  const [attractions, activities] = await Promise.all([Attraction.aggregate(group), Activity.aggregate(group)]);

  const toMap = (rows) => new Map(rows.map((row) => [String(row._id), row.count]));
  return { attractions: toMap(attractions), activities: toMap(activities) };
}

const withCounts = (destination, counts) => ({
  ...destination.toJSON(),
  counts: {
    attractions: counts.attractions.get(String(destination._id)) ?? 0,
    activities: counts.activities.get(String(destination._id)) ?? 0,
  },
});

// ---------- Destinations ----------

export async function listDestinations(query) {
  const { page, limit, skip } = getPaging(query);

  const filter = {};
  if (query.status) filter.status = query.status;
  if (query.q) filter.$or = [{ name: regexFor(query.q) }, { slug: regexFor(query.q) }, { district: regexFor(query.q) }];

  const sort = { ...(SORTS[query.sort] ?? SORTS.name), _id: 1 };
  const [rows, total] = await Promise.all([
    Destination.find(filter).sort(sort).collation({ locale: "en" }).skip(skip).limit(limit),
    Destination.countDocuments(filter),
  ]);

  const counts = await countsByDestination(rows.map((row) => row._id));
  return { items: rows.map((row) => withCounts(row, counts)), meta: paginationMeta(page, limit, total) };
}

export async function getDestination(idOrSlug) {
  const destination = await findDestination(idOrSlug);
  const counts = await countsByDestination([destination._id]);
  return withCounts(destination, counts);
}

export async function createDestination(body) {
  const slug = body.slug ?? slugify(body.name);
  const doc = new Destination();
  applyChanges(doc, { ...body, slug });
  await persist(doc, "A destination with this name or slug already exists.");
  return getDestination(doc._id);
}

export async function updateDestination(idOrSlug, changes) {
  const doc = await findDestination(idOrSlug);
  applyChanges(doc, changes);
  await persist(doc, "A destination with this name already exists.");
  return getDestination(doc._id);
}

/**
 * Deletes a destination together with its attractions and activities.
 * Saved trips keep working as records: they store the destination's slug,
 * not a link, so they are not touched.
 */
export async function deleteDestination(idOrSlug) {
  const doc = await findDestination(idOrSlug);

  const [attractions, activities] = await Promise.all([
    Attraction.deleteMany({ destination: doc._id }),
    Activity.deleteMany({ destination: doc._id }),
  ]);
  await Destination.deleteOne({ _id: doc._id });

  return {
    id: String(doc._id),
    slug: doc.slug,
    removed: { attractions: attractions.deletedCount, activities: activities.deletedCount },
  };
}

// ---------- Attractions and activities ----------
// Both work the same way, so one factory builds both sets of functions.

function catalogItemService(Model, { label, typeField }) {
  const notFoundError = () => notFound(`${label} not found.`, `${label.toUpperCase()}_NOT_FOUND`);
  const duplicate = `${label} with this name already exists in this destination.`;
  const article = /^[aeiou]/i.test(label) ? "An" : "A";

  async function load(id) {
    if (!OBJECT_ID.test(String(id))) throw notFoundError();
    const doc = await Model.findById(id);
    if (!doc) throw notFoundError();
    return doc;
  }

  const populated = async (doc) => {
    await doc.populate("destination", WITH_DESTINATION);
    return doc;
  };

  return {
    async list(query) {
      const { page, limit, skip } = getPaging(query);

      const filter = {};
      if (query.status) filter.status = query.status;
      if (query[typeField]) filter[typeField] = query[typeField];
      if (query.q) filter.name = regexFor(query.q);
      if (query.destination) filter.destination = (await findDestination(query.destination))._id;

      const sort = { ...(SORTS[query.sort] ?? SORTS.name), _id: 1 };
      const [items, total] = await Promise.all([
        Model.find(filter)
          .sort(sort)
          .collation({ locale: "en" })
          .skip(skip)
          .limit(limit)
          .populate("destination", WITH_DESTINATION),
        Model.countDocuments(filter),
      ]);

      return { items, meta: paginationMeta(page, limit, total) };
    },

    async get(id) {
      return populated(await load(id));
    },

    async create({ destination, ...rest }) {
      const parent = await findDestination(destination);
      const doc = new Model();
      applyChanges(doc, { ...rest, destination: parent._id });
      await persist(doc, `${article} ${duplicate}`);
      return populated(doc);
    },

    async update(id, changes) {
      const doc = await load(id);
      applyChanges(doc, changes);
      await persist(doc, `${article} ${duplicate}`);
      return populated(doc);
    },

    async remove(id) {
      const doc = await load(id);
      await Model.deleteOne({ _id: doc._id });
      return { id: String(doc._id) };
    },
  };
}

export const attractions = catalogItemService(Attraction, { label: "Attraction", typeField: "type" });
export const activities = catalogItemService(Activity, { label: "Activity", typeField: "category" });
