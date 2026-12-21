// Loads the festivals and their dated occurrences into the database:
//   npm run seed:festivals                 add missing festivals and missing dated occurrences
//   npm run seed:festivals -- --dry-run    check everything, write nothing
//
// Reads data/seed/festivals.json. Safe to repeat, and it never changes or
// removes anything that is already in the database: a festival that exists
// only gets dated occurrences it does not have yet (matched by year, label and
// start date). Corrections are made on the admin page, where they are recorded
// in the change history.

import fs from "node:fs/promises";

import { connectDatabase, disconnectDatabase, explainConnectionError } from "../src/config/db.js";
import { scrubMongoCredentials } from "../src/config/mongoUri.js";
import { Festival } from "../src/models/index.js";

const dryRun = process.argv.slice(2).includes("--dry-run");
const keyOf = (item) => `${item.year}|${item.label ?? ""}|${item.startDate ?? ""}`;

async function main() {
  const { festivals } = JSON.parse(await fs.readFile(new URL("../data/seed/festivals.json", import.meta.url), "utf8"));

  await connectDatabase();
  const stats = { created: 0, occurrencesAdded: 0, unchanged: 0 };

  for (const data of festivals) {
    const existing = await Festival.findOne({ slug: data.slug });

    if (!existing) {
      const record = new Festival(data);
      if (dryRun) await record.validate();
      else await record.save();
      stats.created += 1;
      stats.occurrencesAdded += data.occurrences.length;
      continue;
    }

    const have = new Set(existing.occurrences.map(keyOf));
    const missing = data.occurrences.filter((item) => !have.has(keyOf(item)));
    if (missing.length === 0) {
      stats.unchanged += 1;
      continue;
    }
    existing.occurrences.push(...missing);
    if (dryRun) await existing.validate();
    else await existing.save();
    stats.occurrencesAdded += missing.length;
  }

  console.log(`Festivals${dryRun ? " (dry run, nothing written)" : ""}:`);
  console.log(`  created ${stats.created}, dated occurrences added ${stats.occurrencesAdded}, unchanged ${stats.unchanged}`);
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
