import { Router } from "express";

import {
  destinationFacets,
  getDestination,
  listDestinations,
  nearbyDestinations,
  searchDestinations,
} from "../controllers/catalog.controller.js";
import { validate } from "../middleware/validate.js";
import {
  destinationListQuery,
  destinationSearchQuery,
  nearbyQuery,
  slugOrIdParams,
} from "../validators/catalog.js";

const router = Router();

router.get("/", validate({ query: destinationListQuery }), listDestinations);
// "/search" must come before "/:id", or "search" would be read as an id.
router.get("/search", validate({ query: destinationSearchQuery }), searchDestinations);
// Provinces (with districts) and categories, with counts, for browsing.
router.get("/facets", destinationFacets);
router.get("/:id/nearby", validate({ params: slugOrIdParams, query: nearbyQuery }), nearbyDestinations);
router.get("/:id", validate({ params: slugOrIdParams }), getDestination);

export default router;