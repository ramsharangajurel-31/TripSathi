import { Router } from "express";

import { listFestivals } from "../controllers/festivals.controller.js";

const router = Router();

// Public: the festival list with dated occurrences (status and source included).
router.get("/", listFestivals);

export default router;
