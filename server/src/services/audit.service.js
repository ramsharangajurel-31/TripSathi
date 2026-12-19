import { AuditLog } from "../models/index.js";
import { MAX_AUDIT_EXPORT } from "./auditExport.js";
import { getPaging, paginationMeta } from "../utils/pagination.js";
import { escapeRegex } from "../utils/regex.js";
import { logger } from "../utils/logger.js";

// The administrators' change history.
//
// recordAudit() runs AFTER a change has succeeded and never throws: a problem
// writing the history must not undo or hide the change itself. It is logged
// instead.

const MAX_CHANGES = 30;
const MAX_VALUE = 280;

// Never copied into the history, even if they appear in a record.
const SKIPPED = new Set([
  "id",
  "_id",
  "__v",
  "createdAt",
  "updatedAt",
  "passwordHash",
  "tokenVersion",
  "nameKey",
  "counts",
  "emailVerification",
  "passwordReset",
  "favoriteDestinations",
]);

const isPlainObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value) && !(value instanceof Date);

function flatten(value, prefix = "", out = {}, depth = 0) {
  if (isPlainObject(value) && depth < 3) {
    for (const [key, inner] of Object.entries(value)) {
      if (SKIPPED.has(key)) continue;
      flatten(inner, prefix ? `${prefix}.${key}` : key, out, depth + 1);
    }
  } else if (prefix) {
    out[prefix] = value;
  }
  return out;
}

function show(value) {
  if (value === undefined || value === null) return "";
  const text = value instanceof Date ? value.toISOString() : typeof value === "object" ? JSON.stringify(value) : String(value);
  return text.length > MAX_VALUE ? `${text.slice(0, MAX_VALUE - 1)}…` : text;
}

/**
 * What changed between two records (plain objects or documents): a list of
 * { field, from, to }. Long values are cut, secrets and internal fields are
 * skipped, and the list is capped.
 */
export function diffRecords(before, after) {
  const a = flatten(JSON.parse(JSON.stringify(before ?? {})));
  const b = flatten(JSON.parse(JSON.stringify(after ?? {})));
  const changes = [];

  for (const field of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()) {
    const from = show(a[field]);
    const to = show(b[field]);
    if (from !== to) changes.push({ field, from, to });
  }

  if (changes.length > MAX_CHANGES) {
    const extra = changes.length - MAX_CHANGES;
    return [...changes.slice(0, MAX_CHANGES), { field: "…", from: "", to: `and ${extra} more change${extra === 1 ? "" : "s"}` }];
  }
  return changes;
}

/** An edit that makes a record verified is shown as "verify", not as a plain update. */
export function actionForUpdate(changes) {
  const status = changes.find((item) => item.field === "verificationStatus");
  return status && status.to === "verified" ? "verify" : "update";
}

/**
 * actor: the signed-in administrator (req.user)
 * { action, entity, entityId, label, before, after, note }
 * Pass `before` and `after` for an update, only `after` for a create and only
 * `before` for a delete: the changes are worked out from them.
 */
export async function recordAudit(actor, { action, entity, entityId = "", label = "", before, after, note = "" }) {
  try {
    const changes = diffRecords(before, after);
    if (["update", "verify", "status"].includes(action) && changes.length === 0) {
      return null; // nothing changed, nothing to record
    }

    return await AuditLog.create({
      actor: actor?._id,
      actorName: actor?.fullName ?? "",
      actorEmail: actor?.email ?? "",
      action: action === "update" ? actionForUpdate(changes) : action,
      entity,
      entityId: String(entityId),
      label,
      changes: action === "delete" ? [] : changes,
      note,
    });
  } catch (error) {
    logger.error({ err: error, entity, action }, "Could not write the audit log");
    return null;
  }
}

function auditFilter(query) {
  const filter = {};
  if (query.entity) filter.entity = query.entity;
  if (query.action) filter.action = query.action;
  if (query.entityId) filter.entityId = query.entityId;
  if (query.actor) filter.actor = query.actor;
  if (query.q) filter.label = new RegExp(escapeRegex(query.q), "i");
  return filter;
}

/** A page of the history, newest first. Filters: entity, action, entityId, actor, q (label). */
export async function listAudit(query) {
  const { page, limit, skip } = getPaging(query, 25);
  const filter = auditFilter(query);

  const [items, total] = await Promise.all([
    AuditLog.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit),
    AuditLog.countDocuments(filter),
  ]);

  return { items, meta: paginationMeta(page, limit, total) };
}

/** The newest lines that match the filters, up to MAX_AUDIT_EXPORT, as plain objects. */
export async function exportAudit(query) {
  const filter = auditFilter(query);
  const [rows, total] = await Promise.all([
    AuditLog.find(filter).sort({ createdAt: -1, _id: -1 }).limit(MAX_AUDIT_EXPORT).lean(),
    AuditLog.countDocuments(filter),
  ]);
  return { rows, total, truncated: total > rows.length };
}
