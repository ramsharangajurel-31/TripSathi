import { Router } from "express";

import { createAuthLimiters } from "../middleware/authRateLimiters.js";
import activityRoutes from "./activities.routes.js";
import { createAiRouter } from "./ai.routes.js";
import adminRoutes from "./admin.routes.js";
import attractionRoutes from "./attractions.routes.js";
import { createAuthRouter } from "./auth.routes.js";
import destinationRoutes from "./destinations.routes.js";
import festivalRoutes from "./festivals.routes.js";
import mapsRoutes from "./maps.routes.js";
import notificationRoutes from "./notifications.routes.js";
import { createPlanRouter } from "./plan.routes.js";
import { createSharedRouter } from "./shared.routes.js";
import samplesRoutes from "./samples.routes.js";
import { createTripsRouter } from "./trips.routes.js";
import { createUsersRouter } from "./users.routes.js";
import weatherRoutes from "./weather.routes.js";

/**
 * One router per feature, added as each is built. The health route is
 * mounted separately in app.js so that monitoring is never rate limited.
 * options.authLimits lets tests use tiny limits.
 */
export function createApiRouter({ authLimits } = {}) {
  const router = Router();
  const limiters = createAuthLimiters(authLimits);

  router.use("/auth", createAuthRouter(limiters));
  router.use("/users", createUsersRouter(limiters));
  router.use("/trips", createTripsRouter(limiters));
  router.use("/ai", createAiRouter(limiters));
  router.use("/plan", createPlanRouter(limiters));
  router.use("/shared", createSharedRouter(limiters));
  router.use("/notifications", notificationRoutes);
  router.use("/admin", adminRoutes);
  router.use("/destinations", destinationRoutes);
  router.use("/festivals", festivalRoutes);
  router.use("/attractions", attractionRoutes);
  router.use("/activities", activityRoutes);
  router.use("/weather", weatherRoutes);
  router.use("/maps", mapsRoutes);
  router.use("/samples", samplesRoutes);

  return router;
}