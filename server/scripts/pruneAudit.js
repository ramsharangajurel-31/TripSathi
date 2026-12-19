// Removes old lines from the administrators' change history.
//
//   npm run audit:prune -- --days 365          shows how many lines WOULD go (dry run)
//   npm run audit:prune -- --days 365 --yes    deletes them, and writes one line saying so
//
// Nothing is deleted automatically. Keep everything unless you have a reason.
// Export the history from the admin "Change history" page first if you need a copy.

import { connectDatabase, disconnectDatabase, explainConnectionError } from "../src/config/db.js";
import { scrubMongoCredentials } from "../src/config/mongoUri.js";
import { parsePruneArgs, pruneAudit } from "../src/services/auditRetention.js";

let exitCode = 0;
try {
  const options = parsePruneArgs(process.argv.slice(2));
  await connectDatabase();
  const result = await pruneAudit(options);
  const date = result.cutoff.toISOString().slice(0, 10);

  if (!options.yes) {
    console.log(`Dry run: ${result.matched} lines are older than ${date} (${options.days} days).`);
    console.log("Nothing was deleted. Add --yes to delete them.");
  } else {
    console.log(`Deleted ${result.deleted} lines older than ${date}.`);
  }
} catch (error) {
  exitCode = 1;
  console.error(`Failed: ${scrubMongoCredentials(error.message)}`);
  if (/connect|ENOTFOUND|ECONN|Server selection/i.test(error.message)) console.error(`Hint: ${explainConnectionError(error)}`);
} finally {
  await disconnectDatabase().catch(() => {});
  process.exit(exitCode);
}
