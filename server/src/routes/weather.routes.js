import { Router } from "express";

import { currentWeather, destinationWeather } from "../controllers/weather.controller.js";
import { requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { slugOrIdParams } from "../validators/catalog.js";
import { currentQuery, weatherQuery } from "../validators/weather.js";

const router = Router();

// "Right now" for every destination is public (the home page shows it). It is
// one cached request to the weather service, shared by everyone, so anonymous
// visitors cannot use up the allowance.
router.get("/current", validate({ query: currentQuery }), currentWeather);

// Date-range weather needs a signed-in user: each trip asks for its own dates.

router.get(
  "/destinations/:id",
  requireAuth,
  validate({ params: slugOrIdParams, query: weatherQuery }),
  destinationWeather
);

export default router;
