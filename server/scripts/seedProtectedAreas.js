// Loads protected-area entry fees into the database:
//   npm run seed:parks                 add missing areas only (safe to repeat)
//   npm run seed:parks -- --dry-run    check everything, write nothing
//   npm run seed:parks -- --update     also refresh areas still marked "estimated"
//
// Reads data/seed/protected-area-fees.csv and data/seed/protected-area-links.json.
// Every area is stored as "estimated" (awaiting verification). Areas a person
// has marked "verified" are never overwritten.

import fs from "node:fs/promises";

import { connectDatabase, disconnectDatabase, explainConnectionError } from "../src/config/db.js";
import { scrubMongoCredentials } from "../src/config/mongoUri.js";
import { Destination, ProtectedArea } from "../src/models/index.js";
import { buildProtectedAreas } from "./lib/protectedAreas.js";

const args = new Set(process.argv.slice(2));
const dryRun = args.has("--dry-run");
const update = args.has("--update");

const seedDir = new URL("../data/seed/", import.meta.url);

async function main() {
  const csv = await fs.readFile(new URL("protected-area-fees.csv", seedDir), "utf8");
  const { links } = JSON.parse(await fs.readFile(new URL("protected-area-links.json", seedDir), "utf8"));

  await connectDatabase();

  const slugs = new Set((await Destination.find({}, "slug").lean()).map((doc) => doc.slug));
  const { records, errors } = buildProtectedAreas(csv, links, { knownDestinations: slugs });

  const stats = { created: 0, updated: 0, unchanged: 0, protectedRecords: 0 };

  for (const data of records) {
    const existing = await ProtectedArea.findOne({ slug: data.slug });

    if (!existing) {
      const record = new ProtectedArea(data);
      if (dryRun) await record.validate();
      else await record.save();
      stats.created += 1;
    } else if (!update) {
      stats.unchanged += 1;
    } else if (existing.verificationStatus !== "estimated") {
      stats.protectedRecords += 1;
    } else {
      const { slug, ...fields } = data;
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

  console.log(`Protected areas${dryRun ? " (dry run, nothing written)" : ""}:`);
  console.log(`  created ${stats.created}, updated ${stats.updated}, unchanged ${stats.unchanged}, protected (verified) ${stats.protectedRecords}`);

  if (errors.length > 0) {
    console.log(`\n${errors.length} problem(s), these rows were NOT loaded:`);
    for (const line of errors) console.log(`  - ${line}`);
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
