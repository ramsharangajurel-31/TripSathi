import { Router } from "express";

import {
  compareTrips,
  createTrip,
  deleteTrip,
  getAlternatives,
  getTrip,
  getVersion,
  listTrips,
  listVersions,
  previewTrip,
  regenerateTrip,
  restoreVersion,
  saveSimulation,
  setSaved,
  simulate,
  updateTrip,
} from "../controllers/trips.controller.js";
import { requireAuth } from "../middleware/auth.js";
import { noStore } from "../middleware/noStore.js";
import { validate } from "../middleware/validate.js";
import {
  compareBody,
  createTripBody,
  previewTripBody,
  regenerateBody,
  restoreBody,
  savedBody,
  scenarioBody,
  tripIdParams,
  tripListQuery,
  updateTripBody,
  versionParams,
} from "../validators/trips.js";

/** limiters: from createAuthLimiters(). Every route needs a signed-in user. */
export function createTripsRouter(limiters) {
  const router = Router();

  router.use(requireAuth, noStore);

  router.get("/", validate({ query: tripListQuery }), listTrips);
  router.post("/", limiters.tripCreate, validate({ body: createTripBody }), createTrip);

  // Fixed paths before "/:id", so "preview" and "compare" are never read as ids.
  router.post("/preview", limiters.planning, validate({ body: previewTripBody }), previewTrip);
  router.post("/compare", limiters.planning, validate({ body: compareBody }), compareTrips);

  router.get("/:id", validate({ params: tripIdParams }), getTrip);
  router.patch("/:id/saved", validate({ params: tripIdParams, body: savedBody }), setSaved);
  router.patch("/:id", validate({ params: tripIdParams, body: updateTripBody }), updateTrip);
  router.delete("/:id", validate({ params: tripIdParams }), deleteTrip);

  router.get("/:id/alternatives", limiters.planning, validate({ params: tripIdParams }), getAlternatives);
  router.post("/:id/simulate", limiters.planning, validate({ params: tripIdParams, body: scenarioBody }), simulate);
  router.post(
    "/:id/simulate/save",
    limiters.tripCreate,
    validate({ params: tripIdParams, body: scenarioBody }),
    saveSimulation
  );
  router.post("/:id/regenerate", limiters.planning, validate({ params: tripIdParams, body: regenerateBody }), regenerateTrip);

  router.get("/:id/versions", validate({ params: tripIdParams }), listVersions);
  router.get("/:id/versions/:version", validate({ params: versionParams }), getVersion);
  router.post("/:id/versions/:version/restore", validate({ params: versionParams, body: restoreBody }), restoreVersion);

  return router;
}