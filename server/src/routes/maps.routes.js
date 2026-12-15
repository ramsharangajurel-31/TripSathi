import { Router } from "express";

import { attractions, places, route } from "../controllers/maps.controller.js";
import { requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { routeQuery } from "../validators/maps.js";

const router = Router();

// The home page map: public catalog facts only (name, place, point).
router.get("/places", places);

// Attractions that have a saved location, for the same map (public).
router.get("/attractions", attractions);

// Routes call an outside service (and are cached), so they need a signed-in user.
router.get("/route", requireAuth, validate({ query: routeQuery }), route);

export default router;
