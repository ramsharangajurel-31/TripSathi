// Loads the draft risk profiles into the database:
//   npm run seed:risk                 add missing profiles only (safe to repeat)
//   npm run seed:risk -- --dry-run    check everything, write nothing
//   npm run seed:risk -- --update     also refresh profiles still marked "estimated"
//
// Reads data/seed/risk-profiles.json. Every profile is stored as "estimated".
// Profiles a person has marked "verified" are never overwritten. A profile for
// a destination that is not in the database is reported and skipped.

import fs from "node:fs/promises";

import { connectDatabase, disconnectDatabase, explainConnectionError } from "../src/config/db.js";
import { scrubMongoCredentials } from "../src/config/mongoUri.js";
import { Destination, RiskProfile } from "../src/models/index.js";

const args = new Set(process.argv.slice(2));
const dryRun = args.has("--dry-run");
const update = args.has("--update");

async function main() {
  const { profiles } = JSON.parse(await fs.readFile(new URL("../data/seed/risk-profiles.json", import.meta.url), "utf8"));

  await connectDatabase();
  const slugs = new Set((await Destination.find({}, "slug").lean()).map((doc) => doc.slug));

  const stats = { created: 0, updated: 0, unchanged: 0, protectedRecords: 0 };
  const problems = [];

  for (const data of profiles) {
    if (!slugs.has(data.destination)) {
      problems.push(`${data.destination}: no such destination in the database (load the catalog first).`);
      continue;
    }

    const existing = await RiskProfile.findOne({ destination: data.destination });
    if (!existing) {
      const record = new RiskProfile({ ...data, verificationStatus: "estimated" });
      if (dryRun) await record.validate();
      else await record.save();
      stats.created += 1;
    } else if (!update) {
      stats.unchanged += 1;
    } else if (existing.verificationStatus !== "estimated") {
      stats.protectedRecords += 1;
    } else {
      const { destination, ...fields } = data;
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

  console.log(`Risk profiles${dryRun ? " (dry run, nothing written)" : ""}:`);
  console.log(`  created ${stats.created}, updated ${stats.updated}, unchanged ${stats.unchanged}, protected (verified) ${stats.protectedRecords}`);

  if (problems.length > 0) {
    console.log(`\n${problems.length} problem(s), these profiles were NOT loaded:`);
    for (const line of problems) console.log(`  - ${line}`);
    process.exitCode = 1;
  }
}

try {
  await main();
} catch (error) {
  console.error(`Seeding FAILED: ${scrubMongoCredentials(error.message)}`);
  console.error(`Hint: ${explainConnectionError(error)}`);
  process.exitCode = 1;
} finally {
  await disconnectDatabase();
}
