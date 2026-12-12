import { Router } from "express";

import {
  activityHandlers,
  attractionHandlers,
  createDestination,
  deleteDestination,
  deleteUser,
  getDestination,
  getUser,
  listDestinations,
  listUsers,
  overview,
  setUserStatus,
  updateDestination,
} from "../controllers/admin.controller.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { noStore } from "../middleware/noStore.js";
import { validate } from "../middleware/validate.js";
import {
  adminActivitiesQuery,
  adminAttractionsQuery,
  adminDestinationsQuery,
  createActivityBody,
  createAttractionBody,
  createDestinationBody,
  updateActivityBody,
  updateAttractionBody,
  updateDestinationBody,
  userStatusBody,
} from "../validators/admin.js";
import { objectIdParams, slugOrIdParams } from "../validators/catalog.js";
import { adminUsersQuery } from "../validators/users.js";

// Everything under /api/admin needs a signed-in ADMINISTRATOR. The role is
// read from the database on every request, not from the token.
const router = Router();

router.use(requireAuth, requireRole("admin"), noStore);

router.get("/overview", overview);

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

export default router;
