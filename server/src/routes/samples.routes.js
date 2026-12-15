import { Router } from "express";

import { samples } from "../controllers/samples.controller.js";

const router = Router();

// Example trips for the home page: planned by the real planner, public, stored nowhere.
router.get("/", samples);

export default router;
