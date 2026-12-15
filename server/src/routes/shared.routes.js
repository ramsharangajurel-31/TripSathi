import { Router } from "express";
import { z } from "zod";

import { getSharedTrip } from "../controllers/trips.controller.js";
import { noStore } from "../middleware/noStore.js";
import { validate } from "../middleware/validate.js";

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

  return router;
}
