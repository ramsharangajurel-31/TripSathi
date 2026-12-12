import { Router } from "express";

import { places, route } from "../controllers/maps.controller.js";
import { requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { routeQuery } from "../validators/maps.js";

const router = Router();

// The home page map: public catalog facts only (name, place, point).
router.get("/places", places);

// Routes call an outside service (and are cached), so they need a signed-in user.
router.get("/route", requireAuth, validate({ query: routeQuery }), route);

export default router;
