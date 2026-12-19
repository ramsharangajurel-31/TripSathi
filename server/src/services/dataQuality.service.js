import { ALTITUDE_RULES } from "./planner/risk/constants.js";
import { Activity, Attraction, Destination, ProtectedArea, RiskProfile, RouteLeg } from "../models/index.js";
import { findNearDuplicates } from "./duplicates.js";

// How trustworthy the data is, in numbers. Read-only.
//
//  verified    a person checked it against a named source on a recorded date
//  estimated   everything else (including everything seeded by the project)
//  stale       verified, but the check is more than a year old

export const STALE_DAYS = 365;

const NO_POINT = { $or: [{ "location.coordinates.0": { $exists: false } }, { location: null }] };

/** Turns the groups MongoDB returned into { total, verified, estimated, stale }. */
export function summarizeQuality(groups, stale = 0) {
  const count = (status) => groups.find((group) => group._id === status)?.count ?? 0;
  const verified = count("verified");
  const estimated = groups.filter((group) => group._id !== "verified").reduce((sum, group) => sum + group.count, 0);

  return {
    total: verified + estimated,
    verified,
    estimated,
    stale,
    verifiedPercent: verified + estimated === 0 ? 0 : Math.round((verified * 100) / (verified + estimated)),
  };
}

async function quality(Model, { activeOnly = false } = {}, now = new Date()) {
  const base = activeOnly ? { status: "active" } : {};
  const limit = new Date(now.getTime() - STALE_DAYS * 24 * 60 * 60 * 1000);

  const [groups, stale] = await Promise.all([
    Model.aggregate([{ $match: base }, { $group: { _id: "$verificationStatus", count: { $sum: 1 } } }]),
    Model.countDocuments({ ...base, verificationStatus: "verified", lastVerifiedAt: { $lt: limit } }),
  ]);
  return summarizeQuality(groups, stale);
}

export async function getDataQuality(now = new Date()) {
  const [destinations, attractions, activities, protectedAreas, routeLegs, riskProfiles] = await Promise.all([
    quality(Destination, {}, now),
    quality(Attraction, {}, now),
    quality(Activity, {}, now),
    quality(ProtectedArea, {}, now),
    quality(RouteLeg, {}, now),
    quality(RiskProfile, {}, now),
  ]);

  const [destinationsNoPoint, attractionsNoPoint, hiddenDestinations, byMethod, destinationSlugs, legs] = await Promise.all([
    Destination.countDocuments({ status: "active", ...NO_POINT }),
    Attraction.countDocuments({ status: "active", ...NO_POINT }),
    Destination.countDocuments({ status: "inactive" }),
    RouteLeg.aggregate([{ $match: { status: "active" } }, { $group: { _id: "$method", count: { $sum: 1 } } }]),
    Destination.find({ status: "active" }, "slug").lean(),
    RouteLeg.find({ status: "active", mode: "road" }, "from to").lean(),
  ]);

  // Destinations with no stored road leg at all: the planner can only guess for them.
  const linked = new Set(legs.flatMap((leg) => [leg.from, leg.to]));
  const noRoadLeg = destinationSlugs.map((item) => item.slug).filter((slug) => !linked.has(slug));

  // High destinations (where acclimatisation matters) that have no risk profile yet.
  const [high, profiled] = await Promise.all([
    Destination.find({ status: "active", altitudeM: { $gte: ALTITUDE_RULES.startsAtM } }, "slug").lean(),
    RiskProfile.find({}, "destination").lean(),
  ]);
  const haveProfile = new Set(profiled.map((item) => item.destination));
  const highWithoutProfile = high.map((item) => item.slug).filter((slug) => !haveProfile.has(slug));

  const [destNames, attrNames, actNames] = await Promise.all([
    Destination.find({}, "name").lean(),
    Attraction.find({}, "name destination").lean(),
    Activity.find({}, "name destination").lean(),
  ]);
  const nameOf = (rows, scope) => rows.map((row) => ({ id: String(row._id), name: row.name, scope: scope(row) }));
  const destinationName = new Map(destNames.map((row) => [String(row._id), row.name]));
  const withPlace = (pairs) => pairs.map(({ scope, ...pair }) => ({ ...pair, destination: destinationName.get(scope) ?? null }));
  const nearDuplicates = {
    destinations: withPlace(findNearDuplicates(nameOf(destNames, () => "all"))).map((pair) => ({ ...pair, destination: null })),
    attractions: withPlace(findNearDuplicates(nameOf(attrNames, (row) => String(row.destination)))),
    activities: withPlace(findNearDuplicates(nameOf(actNames, (row) => String(row.destination)))),
  };

  return {
    generatedAt: now.toISOString(),
    staleAfterDays: STALE_DAYS,
    collections: { destinations, attractions, activities, protectedAreas, routeLegs, riskProfiles },
    gaps: {
      destinationsWithoutCoordinates: destinationsNoPoint,
      attractionsWithoutCoordinates: attractionsNoPoint,
      hiddenDestinations,
      destinationsWithoutRoadLeg: noRoadLeg.length,
      destinationsWithoutRoadLegList: noRoadLeg.slice(0, 50),
      highDestinationsWithoutRiskProfile: highWithoutProfile.length,
      highDestinationsWithoutRiskProfileList: highWithoutProfile.slice(0, 50),
    },
    nearDuplicates,
    routeLegsByMethod: Object.fromEntries(byMethod.map((item) => [item._id, item.count])),
    note: "Nothing is verified until a person checks it against a named source. Fees and routes are planning estimates.",
  };
}
