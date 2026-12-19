// Manual clean-up of old change-history lines (run by scripts/pruneAudit.js).
// There is no automatic deletion: the default is to keep every line. A run is
// a DRY RUN unless --yes is given, and a real run writes one line of its own.

import { AuditLog } from "../models/index.js";

export const MIN_RETENTION_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Reads `--days N` and `--yes`. Throws a readable message for anything else. */
export function parsePruneArgs(argv) {
  let days = null;
  let yes = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--yes") yes = true;
    else if (arg === "--days") {
      days = Number(argv[i + 1]);
      i += 1;
    } else if (arg.startsWith("--days=")) days = Number(arg.slice(7));
    else throw new Error(`Unknown option: ${arg}`);
  }

  if (!Number.isInteger(days)) throw new Error("Give the age to keep: --days 365");
  if (days < MIN_RETENTION_DAYS) throw new Error(`Keep at least ${MIN_RETENTION_DAYS} days.`);
  return { days, yes };
}

export const cutoffFor = (days, now = Date.now()) => new Date(now - days * DAY_MS);

/** Counts (and, with yes, deletes) lines older than `days`. Returns { cutoff, matched, deleted }. */
export async function pruneAudit({ days, yes }, now = Date.now()) {
  const cutoff = cutoffFor(days, now);
  const filter = { createdAt: { $lt: cutoff } };
  const matched = await AuditLog.countDocuments(filter);

  if (!yes || matched === 0) return { cutoff, matched, deleted: 0 };

  const { deletedCount } = await AuditLog.deleteMany(filter);
  await AuditLog.create({
    actorName: "Prune script",
    action: "delete",
    entity: "audit-log",
    label: `Removed ${deletedCount} lines older than ${cutoff.toISOString().slice(0, 10)}`,
    note: `Kept the last ${days} days.`,
  });
  return { cutoff, matched, deleted: deletedCount };
}
