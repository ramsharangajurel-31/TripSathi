import { Router } from "express";
import { z } from "zod";

import { copySharedTrip, getSharedTrip } from "../controllers/trips.controller.js";
import { requireAuth } from "../middleware/auth.js";
import { noStore } from "../middleware/noStore.js";
import { validate } from "../middleware/validate.js";
import { duplicateBody } from "../validators/trips.js";

// Any text: a malformed token and an unknown one must get the same 404.
const tokenParams = z.strictObject({ token: z.string().min(1).max(100) });

/**
 * Trips shared by link. No sign-in. The route is limited like the other public
 * planning routes, and the answer is never cached.
 */
export function createSharedRouter(limiters) {
  const router = Router();

  router.use(noStore);
  router.get("/:token", limiters.planning, validate({ params: tokenParams }), getSharedTrip);

  // A signed-in visitor makes their own copy of the shared trip on new dates.
  router.post("/:token/copy", requireAuth, limiters.tripCreate, validate({ params: tokenParams, body: duplicateBody }), copySharedTrip);

  return router;
}
