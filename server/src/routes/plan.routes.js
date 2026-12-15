import { Router } from "express";

import { previewTrip } from "../controllers/trips.controller.js";
import { noStore } from "../middleware/noStore.js";
import { validate } from "../middleware/validate.js";
import { previewTripBody } from "../validators/trips.js";

/**
 * Planning without an account: the visitor sees a full itinerary and its cost,
 * and is asked to sign up only to SAVE it. Nothing is stored, and the request
 * is limited like the signed-in preview (limiters.planning).
 */
export function createPlanRouter(limiters) {
  const router = Router();

  router.use(noStore);
  router.post("/preview", limiters.planning, validate({ body: previewTripBody }), previewTrip);

  return router;
}
