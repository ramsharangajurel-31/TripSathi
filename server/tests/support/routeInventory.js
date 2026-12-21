// Lists every route of the API with its method, by walking the routers.
// Used by the security tests so that a new route cannot be added without being noticed.

import { createAuthLimiters } from "../../src/middleware/authRateLimiters.js";
import activityRoutes from "../../src/routes/activities.routes.js";
import { createAiRouter } from "../../src/routes/ai.routes.js";
import adminRoutes from "../../src/routes/admin.routes.js";
import attractionRoutes from "../../src/routes/attractions.routes.js";
import { createAuthRouter } from "../../src/routes/auth.routes.js";
import destinationRoutes from "../../src/routes/destinations.routes.js";
import festivalRoutes from "../../src/routes/festivals.routes.js";
import mapsRoutes from "../../src/routes/maps.routes.js";
import notificationRoutes from "../../src/routes/notifications.routes.js";
import { createPlanRouter } from "../../src/routes/plan.routes.js";
import { createSharedRouter } from "../../src/routes/shared.routes.js";
import samplesRoutes from "../../src/routes/samples.routes.js";
import { createTripsRouter } from "../../src/routes/trips.routes.js";
import { createUsersRouter } from "../../src/routes/users.routes.js";
import weatherRoutes from "../../src/routes/weather.routes.js";
import { createApiRouter } from "../../src/routes/index.js";

/** The same prefixes, in the same order, as src/routes/index.js. */
export function mounts() {
  const limiters = createAuthLimiters({});
  return [
    ["/auth", createAuthRouter(limiters)],
    ["/users", createUsersRouter(limiters)],
    ["/trips", createTripsRouter(limiters)],
    ["/ai", createAiRouter(limiters)],
    ["/plan", createPlanRouter(limiters)],
    ["/shared", createSharedRouter(limiters)],
    ["/notifications", notificationRoutes],
    ["/admin", adminRoutes],
    ["/destinations", destinationRoutes],
    ["/festivals", festivalRoutes],
    ["/attractions", attractionRoutes],
    ["/activities", activityRoutes],
    ["/weather", weatherRoutes],
    ["/maps", mapsRoutes],
    ["/samples", samplesRoutes],
  ];
}

/** How many routers src/routes/index.js really mounts. */
export const realMountCount = () => createApiRouter().stack.filter((layer) => !layer.route).length;

/** [{ method: "GET", path: "/api/trips/:id" }, ...] */
export function listRoutes() {
  const routes = [];
  for (const [prefix, router] of mounts()) {
    for (const layer of router.stack) {
      if (!layer.route) continue;
      for (const method of Object.keys(layer.route.methods)) {
        routes.push({ method: method.toUpperCase(), path: `/api${prefix}${layer.route.path === "/" ? "" : layer.route.path}` });
      }
    }
  }
  return routes;
}
