import * as catalog from "../services/adminCatalog.service.js";
import * as data from "../services/adminData.service.js";
import * as festivals from "../services/adminFestivals.service.js";
import * as users from "../services/adminUsers.service.js";
import { auditToCsv } from "../services/auditExport.js";
import { exportAudit, listAudit, recordAudit } from "../services/audit.service.js";
import { getSystemStatus } from "../services/adminSystem.service.js";
import { summarizeUsage } from "../services/ai/usage.js";
import { getDataQuality } from "../services/dataQuality.service.js";
import { getOverview } from "../services/adminStats.service.js";
import { sendSuccess } from "../utils/apiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

// ---------- Overview ----------

export const overview = asyncHandler(async (req, res) => {
  sendSuccess(res, await getOverview());
});

// ---------- Change history ----------
// Every change an administrator makes is written to the history AFTER it has
// succeeded (see services/audit.service.js).

const plain = (doc) => (typeof doc?.toJSON === "function" ? doc.toJSON() : doc);

export const listAuditLog = asyncHandler(async (req, res) => {
  const { items, meta } = await listAudit(req.valid.query);
  sendSuccess(res, items, { meta });
});

export const exportAuditLog = asyncHandler(async (req, res) => {
  const { rows, truncated } = await exportAudit(req.valid.query);
  res.set("Content-Type", "text/csv; charset=utf-8");
  res.set("Content-Disposition", `attachment; filename="tripsathi-change-history-${new Date().toISOString().slice(0, 10)}.csv"`);
  if (truncated) res.set("X-Export-Truncated", "true");
  res.send(auditToCsv(rows));
});

export const systemStatus = asyncHandler(async (req, res) => {
  sendSuccess(res, getSystemStatus());
});

export const aiUsage = asyncHandler(async (req, res) => {
  sendSuccess(res, await summarizeUsage({ days: req.valid.query.days }));
});

export const dataQuality = asyncHandler(async (req, res) => {
  sendSuccess(res, await getDataQuality());
});

// ---------- Users ----------

const userLabel = (user) => `${user.fullName} <${user.email}>`;

export const listUsers = asyncHandler(async (req, res) => {
  const { items, meta } = await users.listUsers(req.valid.query);
  sendSuccess(res, items, { meta });
});

export const getUser = asyncHandler(async (req, res) => {
  sendSuccess(res, await users.getUser(req.valid.params.id));
});

export const setUserStatus = asyncHandler(async (req, res) => {
  const before = plain(await users.getUser(req.valid.params.id));
  const after = await users.setUserStatus(req.user, req.valid.params.id, req.valid.body.status);

  await recordAudit(req.user, {
    action: "status",
    entity: "user",
    entityId: before.id,
    label: userLabel(before),
    before: { status: before.status },
    after: { status: plain(after).status },
  });
  sendSuccess(res, after);
});

export const deleteUser = asyncHandler(async (req, res) => {
  const before = plain(await users.getUser(req.valid.params.id));
  const result = await users.deleteUser(req.user, req.valid.params.id);

  await recordAudit(req.user, {
    action: "delete",
    entity: "user",
    entityId: before.id,
    label: userLabel(before),
    note: `Also removed ${result.removed.trips} trips, ${result.removed.notifications} notifications and ${result.removed.sessions} sessions.`,
  });
  sendSuccess(res, result);
});

// ---------- Destinations ----------

export const listDestinations = asyncHandler(async (req, res) => {
  const { items, meta } = await catalog.listDestinations(req.valid.query);
  sendSuccess(res, items, { meta });
});

export const getDestination = asyncHandler(async (req, res) => {
  sendSuccess(res, await catalog.getDestination(req.valid.params.id));
});

export const createDestination = asyncHandler(async (req, res) => {
  const created = await catalog.createDestination(req.valid.body);
  await recordAudit(req.user, { action: "create", entity: "destination", entityId: created.id, label: created.name, after: created });
  sendSuccess(res, created, { status: 201 });
});

export const updateDestination = asyncHandler(async (req, res) => {
  const before = await catalog.getDestination(req.valid.params.id);
  const after = await catalog.updateDestination(req.valid.params.id, req.valid.body);
  await recordAudit(req.user, { action: "update", entity: "destination", entityId: after.id, label: after.name, before, after });
  sendSuccess(res, after);
});

export const deleteDestination = asyncHandler(async (req, res) => {
  const before = await catalog.getDestination(req.valid.params.id);
  const result = await catalog.deleteDestination(req.valid.params.id);
  await recordAudit(req.user, {
    action: "delete",
    entity: "destination",
    entityId: before.id,
    label: before.name,
    note: `Also removed ${result.removed.attractions} attractions and ${result.removed.activities} activities.`,
  });
  sendSuccess(res, result);
});

// ---------- Attractions, activities, park fees and route legs ----------
// They all work the same way, so one function builds the handlers.

function itemHandlers(service, { entity, labelOf }) {
  const record = (req, action, before, after) => {
    const subject = after ?? before;
    return recordAudit(req.user, {
      action,
      entity,
      entityId: subject.id,
      label: labelOf(subject),
      before: before && plain(before),
      after: after && plain(after),
    });
  };

  return {
    list: asyncHandler(async (req, res) => {
      const { items, meta } = await service.list(req.valid.query);
      sendSuccess(res, items, { meta });
    }),
    get: asyncHandler(async (req, res) => sendSuccess(res, await service.get(req.valid.params.id))),
    create: asyncHandler(async (req, res) => {
      const created = await service.create(req.valid.body);
      await record(req, "create", null, created);
      sendSuccess(res, created, { status: 201 });
    }),
    update: asyncHandler(async (req, res) => {
      const before = plain(await service.get(req.valid.params.id));
      const after = await service.update(req.valid.params.id, req.valid.body);
      await record(req, "update", before, after);
      sendSuccess(res, after);
    }),
    remove: asyncHandler(async (req, res) => {
      const before = await service.get(req.valid.params.id);
      const result = await service.remove(req.valid.params.id);
      await record(req, "delete", before, null);
      sendSuccess(res, result);
    }),
  };
}

const withPlace = (name, item) => (item.destination?.name ? `${name} (${item.destination.name})` : name);

export const attractionHandlers = itemHandlers(catalog.attractions, {
  entity: "attraction",
  labelOf: (item) => withPlace(item.name, item),
});
export const activityHandlers = itemHandlers(catalog.activities, {
  entity: "activity",
  labelOf: (item) => withPlace(item.name, item),
});

export const protectedAreaHandlers = itemHandlers(
  { list: data.listProtectedAreas, get: data.getProtectedArea, update: data.updateProtectedArea },
  { entity: "protected-area", labelOf: (item) => item.name }
);

const legLabel = (item) => `${item.from} - ${item.to} (${item.mode})`;
export const routeLegHandlers = itemHandlers(
  {
    list: data.listRouteLegs,
    get: data.getRouteLeg,
    create: data.createRouteLeg,
    update: data.updateRouteLeg,
    remove: data.removeRouteLeg,
  },
  { entity: "route-leg", labelOf: legLabel }
);

export const festivalHandlers = itemHandlers(
  { list: festivals.listFestivals, get: festivals.getFestival, create: festivals.createFestival, update: festivals.updateFestival },
  { entity: "festival", labelOf: (item) => item.name }
);

export const riskProfileHandlers = itemHandlers(
  { list: data.listRiskProfiles, get: data.getRiskProfile, update: data.updateRiskProfile },
  { entity: "risk-profile", labelOf: (item) => item.destination }
);
