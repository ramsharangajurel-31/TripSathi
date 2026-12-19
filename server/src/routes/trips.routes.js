import { Router } from "express";

import {
  compareTrips,
  createTrip,
  deleteTrip,
  duplicateTrip,
  getAlternatives,
  getFeasibility,
  getWeatherPlan,
  getSensitivity,
  simulateBoard,
  applyWeatherProposal,
  getOptimization,
  getChecklist,
  getReadiness,
  saveReadiness,
  exportCalendar,
  getExpenses,
  getShare,
  getTrip,
  getVersion,
  listTrips,
  listVersions,
  previewTrip,
  regenerateTrip,
  resetChecklist,
  restoreVersion,
  saveChecklist,
  saveExpenses,
  saveSimulation,
  startShare,
  stopShare,
  setSaved,
  simulate,
  updateTrip,
} from "../controllers/trips.controller.js";
import { requireAuth } from "../middleware/auth.js";
import { noStore } from "../middleware/noStore.js";
import { validate } from "../middleware/validate.js";
import {
  checklistBody,
  expensesBody,
  compareBody,
  priorityQuery,
  createTripBody,
  duplicateBody,
  previewTripBody,
  regenerateBody,
  restoreBody,
  savedBody,
  scenarioBody,
  tripIdParams,
  weatherApplyBody,
  boardBody,
  readinessBody,
  tripListQuery,
  updateTripBody,
  versionParams,
} from "../validators/trips.js";

/** limiters: from createAuthLimiters(). Every route needs a signed-in user. */
export function createTripsRouter(limiters) {
  const router = Router();

  router.use(noStore, requireAuth);

  router.get("/", validate({ query: tripListQuery }), listTrips);
  router.post("/", limiters.tripCreate, validate({ body: createTripBody }), createTrip);

  // Fixed paths before "/:id", so "preview" and "compare" are never read as ids.
  router.post("/preview", limiters.planning, validate({ body: previewTripBody }), previewTrip);
  router.post("/compare", limiters.planning, validate({ body: compareBody }), compareTrips);

  router.get("/:id", validate({ params: tripIdParams }), getTrip);
  router.patch("/:id/saved", validate({ params: tripIdParams, body: savedBody }), setSaved);
  router.patch("/:id", validate({ params: tripIdParams, body: updateTripBody }), updateTrip);
  router.delete("/:id", validate({ params: tripIdParams }), deleteTrip);

  router.get("/:id/alternatives", limiters.planning, validate({ params: tripIdParams, query: priorityQuery }), getAlternatives);
  router.get("/:id/feasibility", limiters.planning, validate({ params: tripIdParams, query: priorityQuery }), getFeasibility);
  router.get("/:id/weather-plan", limiters.planning, validate({ params: tripIdParams }), getWeatherPlan);
  router.post(
    "/:id/weather-plan/apply",
    limiters.planning,
    validate({ params: tripIdParams, body: weatherApplyBody }),
    applyWeatherProposal
  );
  router.get("/:id/optimize", limiters.planning, validate({ params: tripIdParams, query: priorityQuery }), getOptimization);
  router.get("/:id/sensitivity", limiters.planning, validate({ params: tripIdParams, query: priorityQuery }), getSensitivity);
  router.post("/:id/simulate/compare", limiters.planning, validate({ params: tripIdParams, body: boardBody }), simulateBoard);
  router.post("/:id/simulate", limiters.planning, validate({ params: tripIdParams, body: scenarioBody }), simulate);
  router.post(
    "/:id/simulate/save",
    limiters.tripCreate,
    validate({ params: tripIdParams, body: scenarioBody }),
    saveSimulation
  );
  router.post("/:id/duplicate", limiters.tripCreate, validate({ params: tripIdParams, body: duplicateBody }), duplicateTrip);
  router.post("/:id/regenerate", limiters.planning, validate({ params: tripIdParams, body: regenerateBody }), regenerateTrip);

  router.get("/:id/readiness", limiters.planning, validate({ params: tripIdParams }), getReadiness);
  router.put("/:id/readiness", validate({ params: tripIdParams, body: readinessBody }), saveReadiness);
  router.get("/:id/calendar.ics", limiters.planning, validate({ params: tripIdParams }), exportCalendar);

  router.get("/:id/checklist", validate({ params: tripIdParams }), getChecklist);
  router.put("/:id/checklist", validate({ params: tripIdParams, body: checklistBody }), saveChecklist);
  router.delete("/:id/checklist", validate({ params: tripIdParams }), resetChecklist);

  router.get("/:id/expenses", validate({ params: tripIdParams }), getExpenses);
  router.put("/:id/expenses", validate({ params: tripIdParams, body: expensesBody }), saveExpenses);

  router.get("/:id/share", validate({ params: tripIdParams }), getShare);
  router.post("/:id/share", validate({ params: tripIdParams }), startShare);
  router.delete("/:id/share", validate({ params: tripIdParams }), stopShare);

  router.get("/:id/versions", validate({ params: tripIdParams }), listVersions);
  router.get("/:id/versions/:version", validate({ params: versionParams }), getVersion);
  router.post("/:id/versions/:version/restore", validate({ params: versionParams, body: restoreBody }), restoreVersion);

  return router;
}