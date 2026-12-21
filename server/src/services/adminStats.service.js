import { Activity, Attraction, Destination, Festival, ProtectedArea, RiskProfile, RouteLeg, Trip, User } from "../models/index.js";

// Numbers for the administrator's overview. Trips are private, so only
// counts and groupings are returned here: never a trip's title or contents.

const MONTHS = 6;
const RECENT = 5;
const FEED = 8;

/** The last `months` months as "YYYY-MM", oldest first (UTC). */
export function lastMonths(months = MONTHS, now = new Date()) {
  const keys = [];
  for (let back = months - 1; back >= 0; back -= 1) {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1));
    keys.push(`${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`);
  }
  return keys;
}

const toMap = (rows) => new Map(rows.map((row) => [row._id, row.count]));
const countBy = (field) => [{ $group: { _id: `$${field}`, count: { $sum: 1 } } }];

export async function getOverview(now = new Date()) {
  const months = lastMonths(MONTHS, now);
  const since = new Date(`${months[0]}-01T00:00:00.000Z`);

  const [
    roleRows,
    statusRows,
    destinationRows,
    attractionRows,
    activityRows,
    tripTotal,
    savedTrips,
    perMonthRows,
    budgetRows,
    plannedRows,
    activityTypeRows,
    recentUsers,
    recentTrips,
    usersThisMonth,
    destinationsNoPhoto,
    destinationsNoLocation,
    attractionsNoLocation,
    destinationsUnverified,
    attractionsUnverified,
    attractionsFeeUnknown,
    routeLegsEstimated,
    parkFeesUnverified,
    riskProfilesTotal,
    riskProfilesUnverified,
    festivalDateRows,
  ] = await Promise.all([
    User.aggregate(countBy("role")),
    User.aggregate(countBy("status")),
    Destination.aggregate(countBy("status")),
    Attraction.aggregate(countBy("status")),
    Activity.aggregate(countBy("status")),
    Trip.countDocuments({}),
    Trip.countDocuments({ saved: true }),
    Trip.aggregate([
      { $match: { createdAt: { $gte: since } } },
      { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$createdAt", timezone: "UTC" } }, count: { $sum: 1 } } },
    ]),
    Trip.aggregate(countBy("budget.category")),
    Trip.aggregate([
      { $unwind: "$destinationIds" },
      { $group: { _id: "$destinationIds", count: { $sum: 1 } } },
      { $sort: { count: -1, _id: 1 } },
      { $limit: 5 },
    ]),
    Activity.aggregate(countBy("category")),
    User.find({}).sort({ createdAt: -1 }).limit(RECENT),
    Trip.find({}).sort({ createdAt: -1 }).limit(FEED).select("user destinationIds createdAt").lean(),
    User.countDocuments({ createdAt: { $gte: new Date(`${months.at(-1)}-01T00:00:00.000Z`) } }),
    // Data quality: only records travelers can see (active) are counted.
    Destination.countDocuments({ status: "active", $or: [{ images: { $exists: false } }, { images: { $size: 0 } }] }),
    Destination.countDocuments({ status: "active", location: { $exists: false } }),
    Attraction.countDocuments({ status: "active", location: { $exists: false } }),
    Destination.countDocuments({ status: "active", verificationStatus: { $ne: "verified" } }),
    Attraction.countDocuments({ status: "active", verificationStatus: { $ne: "verified" } }),
    // Planner reference data: what is still only an estimate, or not loaded at all.
    Attraction.countDocuments({ status: "active", entryFee: null }),
    RouteLeg.countDocuments({ status: "active", verificationStatus: { $ne: "verified" } }),
    ProtectedArea.countDocuments({ status: "active", verificationStatus: { $ne: "verified" } }),
    RiskProfile.countDocuments({ status: "active" }),
    RiskProfile.countDocuments({ status: "active", verificationStatus: { $ne: "verified" } }),
    // Festival dates that have a day but no administrator has checked them against the source.
    Festival.aggregate([
      { $match: { status: "active" } },
      { $unwind: "$occurrences" },
      { $match: { "occurrences.startDate": { $exists: true }, "occurrences.reviewState": { $ne: "approved" } } },
      { $count: "count" },
    ]),
  ]);

  const roles = toMap(roleRows);
  const statuses = toMap(statusRows);
  const sum = (rows) => rows.reduce((total, row) => total + row.count, 0);
  const catalog = (rows) => {
    const map = toMap(rows);
    return { total: sum(rows), active: map.get("active") ?? 0, inactive: map.get("inactive") ?? 0 };
  };

  // Names for the destinations and travelers that appear in the lists below.
  const slugs = [...new Set([...plannedRows.map((row) => row._id), ...recentTrips.flatMap((trip) => trip.destinationIds)])];
  const authorIds = [...new Set(recentTrips.map((trip) => String(trip.user)))];
  const [destinations, authors] = await Promise.all([
    Destination.find({ slug: { $in: slugs } }).select("name slug"),
    User.find({ _id: { $in: authorIds } }).select("fullName"),
  ]);
  const destinationName = new Map(destinations.map((item) => [item.slug, item.name]));
  const authorName = new Map(authors.map((item) => [String(item._id), item.fullName]));
  const nameOf = (slug) => destinationName.get(slug) ?? slug;

  const perMonth = toMap(perMonthRows);
  const budgets = toMap(budgetRows);

  const feed = [
    ...recentUsers.map((user) => ({
      id: `user-${user.id}`,
      type: "user",
      time: user.createdAt,
      text: `${user.fullName} joined TripSathi`,
    })),
    ...recentTrips.map((trip) => ({
      id: `trip-${trip._id}`,
      type: "trip",
      time: trip.createdAt,
      text: `${authorName.get(String(trip.user)) ?? "A deleted account"} planned a trip to ${trip.destinationIds
        .map(nameOf)
        .join(", ")}`,
    })),
  ]
    .sort((a, b) => new Date(b.time) - new Date(a.time))
    .slice(0, FEED);

  return {
    counts: {
      users: sum(roleRows),
      travelers: roles.get("user") ?? 0,
      administrators: roles.get("admin") ?? 0,
      activeUsers: statuses.get("active") ?? 0,
      inactiveUsers: statuses.get("inactive") ?? 0,
      destinations: catalog(destinationRows),
      attractions: catalog(attractionRows),
      activities: catalog(activityRows),
      trips: tripTotal,
      savedTrips,
    },
    thisMonth: { users: usersThisMonth, trips: perMonth.get(months.at(-1)) ?? 0 },
    health: {
      destinationsNoPhoto,
      destinationsNoLocation,
      attractionsNoLocation,
      destinationsUnverified,
      attractionsUnverified,
      attractionsFeeUnknown,
      routeLegsEstimated,
      parkFeesUnverified,
      riskProfilesTotal,
      riskProfilesUnverified,
      festivalDatesPending: festivalDateRows[0]?.count ?? 0,
    },
    tripsPerMonth: months.map((month) => ({ month, value: perMonth.get(month) ?? 0 })),
    budgetLevels: ["budget", "standard", "premium"].map((level) => ({ level, value: budgets.get(level) ?? 0 })),
    mostPlanned: plannedRows.map((row) => ({ slug: row._id, name: nameOf(row._id), value: row.count })),
    activitiesByType: activityTypeRows
      .map((row) => ({ category: row._id, value: row.count }))
      .sort((a, b) => b.value - a.value || a.category.localeCompare(b.category)),
    recentUsers: recentUsers.map((user) => user.toJSON()),
    recentActivity: feed,
  };
}
