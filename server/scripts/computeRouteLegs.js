// Asks the public OSRM routing service for the real road distance of the
// pairs in data/seed/route-pairs.json, and stores them as route legs.
//   npm run routes:compute                 show what would be stored, write nothing
//   npm run routes:compute -- --write      store the legs (new pairs only)
//   npm run routes:compute -- --write --refresh   also replace OSRM legs made earlier
//
// Needs internet access to router.project-osrm.org, a free demo server meant
// for light use. A pair that has no coordinates, or whose answer is only a
// straight line, is skipped and listed: a straight line is not road data.
// Legs made by hand or marked verified are never replaced.

import fs from "node:fs/promises";

import { connectDatabase, disconnectDatabase, explainConnectionError } from "../src/config/db.js";
import { scrubMongoCredentials } from "../src/config/mongoUri.js";
import { RouteLeg } from "../src/models/index.js";
import { getRoute } from "../src/services/maps/routing.service.js";
import { legFromOsrm, sortedPair } from "./lib/routeLegs.js";

const args = new Set(process.argv.slice(2));
const write = args.has("--write");
const refresh = args.has("--refresh");

const { pairs } = JSON.parse(await fs.readFile(new URL("../data/seed/route-pairs.json", import.meta.url), "utf8"));

try {
  await connectDatabase();

  const stats = { stored: 0, wouldStore: 0, kept: 0, skipped: 0 };
  const skipped = [];

  for (const [a, b] of pairs) {
    const [from, to] = sortedPair(a, b);
    const existing = await RouteLeg.findOne({ from, to, mode: "road" });

    if (existing && !(refresh && existing.method === "osrm" && existing.verificationStatus === "estimated")) {
      stats.kept += 1;
      continue;
    }

    let leg;
    try {
      const route = await getRoute([from, to]);
      leg = legFromOsrm(from, to, route.legs[0]);
      if (!leg) skipped.push(`${from} - ${to}: the routing service gave no road route (only a straight line).`);
    } catch (error) {
      skipped.push(`${from} - ${to}: ${error.message}`);
    }

    if (!leg) {
      stats.skipped += 1;
      continue;
    }

    console.log(`${from} - ${to}: ${leg.distanceKm} km (about ${leg.durationMinutes ?? "?"} min driving)`);
    if (!write) {
      stats.wouldStore += 1;
    } else if (existing) {
      existing.set(leg);
      await existing.save();
      stats.stored += 1;
    } else {
      await RouteLeg.create(leg);
      stats.stored += 1;
    }
  }

  console.log(`\n${write ? "stored" : "would store"} ${write ? stats.stored : stats.wouldStore}, already there ${stats.kept}, skipped ${stats.skipped}`);
  if (!write && stats.wouldStore > 0) console.log("Nothing was written. Run again with --write to store these.");
  if (skipped.length > 0) {
    console.log("\nSkipped:");
    for (const line of skipped) console.log(`  - ${line}`);
  }
} catch (error) {
  console.error(`Failed: ${scrubMongoCredentials(error.message)}`);
  console.error(`Hint: ${explainConnectionError(error)}`);
  process.exitCode = 1;
} finally {
  await disconnectDatabase();
}
