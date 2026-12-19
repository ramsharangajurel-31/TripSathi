// Loads route legs into the database from what the planner already knows:
//   npm run seed:routes                 add missing legs only (safe to repeat)
//   npm run seed:routes -- --dry-run    check everything, write nothing
//   npm run seed:routes -- --update     also refresh legs still marked "estimated"
//                                       that came from the seed (never OSRM or manual ones)
//
// Result: one road leg between Kathmandu and every destination, the road
// overrides and the flight table. These are the same numbers the planner used
// before, now stored where an admin can see and correct them.

import { connectDatabase, disconnectDatabase, explainConnectionError } from "../src/config/db.js";
import { scrubMongoCredentials } from "../src/config/mongoUri.js";
import { Destination, RouteLeg } from "../src/models/index.js";
import { FLIGHT_ROUTES, ROAD_ROUTE_OVERRIDES } from "../src/services/planner/options.js";
import { legsFromPlannerData } from "./lib/routeLegs.js";

const args = new Set(process.argv.slice(2));
const dryRun = args.has("--dry-run");
const update = args.has("--update");

try {
  await connectDatabase();

  const destinations = await Destination.find({}, "slug fromKathmandu").lean();
  const { legs, problems } = legsFromPlannerData({
    destinations,
    roadOverrides: ROAD_ROUTE_OVERRIDES,
    flightRoutes: FLIGHT_ROUTES,
  });

  const stats = { created: 0, updated: 0, unchanged: 0, protectedRecords: 0 };

  for (const data of legs) {
    const existing = await RouteLeg.findOne({ from: data.from, to: data.to, mode: data.mode });

    if (!existing) {
      const record = new RouteLeg(data);
      if (dryRun) await record.validate();
      else await record.save();
      stats.created += 1;
    } else if (!update) {
      stats.unchanged += 1;
    } else if (existing.verificationStatus !== "estimated" || existing.method !== "seed-estimate") {
      stats.protectedRecords += 1;
    } else {
      const { from, to, mode, ...fields } = data;
      existing.set(fields);
      if (!existing.isModified()) {
        stats.unchanged += 1;
      } else {
        if (dryRun) await existing.validate();
        else await existing.save();
        stats.updated += 1;
      }
    }
  }

  console.log(`Route legs${dryRun ? " (dry run, nothing written)" : ""}:`);
  console.log(`  created ${stats.created}, updated ${stats.updated}, unchanged ${stats.unchanged}, protected ${stats.protectedRecords}`);

  if (problems.length > 0) {
    console.log(`\n${problems.length} problem(s):`);
    for (const line of problems) console.log(`  - ${line}`);
    process.exitCode = 1;
  }
} catch (error) {
  console.error(`Seeding FAILED: ${scrubMongoCredentials(error.message)}`);
  console.error(`Hint: ${explainConnectionError(error)}`);
  process.exitCode = 1;
} finally {
  await disconnectDatabase();
}
