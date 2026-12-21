import { Router } from "express";

import {
  activityHandlers,
  attractionHandlers,
  createDestination,
  aiUsage,
  exportAuditLog,
  festivalHandlers,
  systemStatus,
  dataQuality,
  deleteDestination,
  deleteUser,
  getDestination,
  getUser,
  listAuditLog,
  listDestinations,
  listUsers,
  overview,
  protectedAreaHandlers,
  riskProfileHandlers,
  routeLegHandlers,
  setUserStatus,
  updateDestination,
} from "../controllers/admin.controller.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { noStore } from "../middleware/noStore.js";
import { validate } from "../middleware/validate.js";
import {
  adminActivitiesQuery,
  adminAttractionsQuery,
  adminAuditQuery,
  adminAuditExportQuery,
  aiUsageQuery,
  adminDestinationsQuery,
  adminFestivalsQuery,
  adminProtectedAreasQuery,
  adminRiskProfilesQuery,
  adminRouteLegsQuery,
  createActivityBody,
  createAttractionBody,
  createDestinationBody,
  createFestivalBody,
  createRouteLegBody,
  updateActivityBody,
  updateAttractionBody,
  updateDestinationBody,
  updateFestivalBody,
  updateProtectedAreaBody,
  updateRiskProfileBody,
  updateRouteLegBody,
  userStatusBody,
} from "../validators/admin.js";
import { objectIdParams, slugOrIdParams } from "../validators/catalog.js";
import { adminUsersQuery } from "../validators/users.js";

// Everything under /api/admin needs a signed-in ADMINISTRATOR. The role is
// read from the database on every request, not from the token.
const router = Router();

router.use(noStore, requireAuth, requireRole("admin")); // noStore first: a 401 or 403 must not be cached either

router.get("/overview", overview);
router.get("/data-quality", dataQuality);
router.get("/ai-usage", validate({ query: aiUsageQuery }), aiUsage);

// Change history (read only: nothing here can edit or delete a line)
router.get("/system", systemStatus);
router.get("/audit-log/export.csv", validate({ query: adminAuditExportQuery }), exportAuditLog);
router.get("/audit-log", validate({ query: adminAuditQuery }), listAuditLog);

// Users
router.get("/users", validate({ query: adminUsersQuery }), listUsers);
router.get("/users/:id", validate({ params: objectIdParams }), getUser);
router.patch("/users/:id/status", validate({ params: objectIdParams, body: userStatusBody }), setUserStatus);
router.delete("/users/:id", validate({ params: objectIdParams }), deleteUser);

// Destinations (":id" is the slug or the id)
router.get("/destinations", validate({ query: adminDestinationsQuery }), listDestinations);
router.post("/destinations", validate({ body: createDestinationBody }), createDestination);
router.get("/destinations/:id", validate({ params: slugOrIdParams }), getDestination);
router.patch(
  "/destinations/:id",
  validate({ params: slugOrIdParams, body: updateDestinationBody }),
  updateDestination
);
router.delete("/destinations/:id", validate({ params: slugOrIdParams }), deleteDestination);

// Attractions
router.get("/attractions", validate({ query: adminAttractionsQuery }), attractionHandlers.list);
router.post("/attractions", validate({ body: createAttractionBody }), attractionHandlers.create);
router.get("/attractions/:id", validate({ params: objectIdParams }), attractionHandlers.get);
router.patch(
  "/attractions/:id",
  validate({ params: objectIdParams, body: updateAttractionBody }),
  attractionHandlers.update
);
router.delete("/attractions/:id", validate({ params: objectIdParams }), attractionHandlers.remove);

// Activities
router.get("/activities", validate({ query: adminActivitiesQuery }), activityHandlers.list);
router.post("/activities", validate({ body: createActivityBody }), activityHandlers.create);
router.get("/activities/:id", validate({ params: objectIdParams }), activityHandlers.get);
router.patch(
  "/activities/:id",
  validate({ params: objectIdParams, body: updateActivityBody }),
  activityHandlers.update
);
router.delete("/activities/:id", validate({ params: objectIdParams }), activityHandlers.remove);

// Park entry fees (loaded from the CSV with npm run seed:parks; corrected and verified here)
router.get("/protected-areas", validate({ query: adminProtectedAreasQuery }), protectedAreaHandlers.list);
router.get("/protected-areas/:id", validate({ params: objectIdParams }), protectedAreaHandlers.get);
router.patch(
  "/protected-areas/:id",
  validate({ params: objectIdParams, body: updateProtectedAreaBody }),
  protectedAreaHandlers.update
);

// Risk profiles (hazards, closures, permits per destination; loaded by npm run seed:risk)
router.get("/risk-profiles", validate({ query: adminRiskProfilesQuery }), riskProfileHandlers.list);
router.get("/risk-profiles/:id", validate({ params: objectIdParams }), riskProfileHandlers.get);
router.patch("/risk-profiles/:id", validate({ params: objectIdParams, body: updateRiskProfileBody }), riskProfileHandlers.update);

// Festivals and their dated occurrences (no delete: set a festival to inactive to hide it)
router.get("/festivals", validate({ query: adminFestivalsQuery }), festivalHandlers.list);
router.post("/festivals", validate({ body: createFestivalBody }), festivalHandlers.create);
router.get("/festivals/:id", validate({ params: slugOrIdParams }), festivalHandlers.get);
router.patch("/festivals/:id", validate({ params: slugOrIdParams, body: updateFestivalBody }), festivalHandlers.update);

// Route legs (travel between two destinations)
router.get("/route-legs", validate({ query: adminRouteLegsQuery }), routeLegHandlers.list);
router.post("/route-legs", validate({ body: createRouteLegBody }), routeLegHandlers.create);
router.get("/route-legs/:id", validate({ params: objectIdParams }), routeLegHandlers.get);
router.patch("/route-legs/:id", validate({ params: objectIdParams, body: updateRouteLegBody }), routeLegHandlers.update);
router.delete("/route-legs/:id", validate({ params: objectIdParams }), routeLegHandlers.remove);

export default router;
