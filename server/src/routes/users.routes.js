import { Router } from "express";

import {
  addFavorite,
  changePassword,
  getProfile,
  listFavorites,
  removeFavorite,
  updateProfile,
} from "../controllers/users.controller.js";
import { requireAuth } from "../middleware/auth.js";
import { noStore } from "../middleware/noStore.js";
import { validate } from "../middleware/validate.js";
import { changePasswordBody, favoriteParams, updateProfileBody } from "../validators/users.js";

/** limiters: from createAuthLimiters(). Every route needs a signed-in user. */
export function createUsersRouter(limiters) {
  const router = Router();

  router.use(requireAuth, noStore);

  router.get("/profile", getProfile);
  router.patch("/profile", limiters.credentials, validate({ body: updateProfileBody }), updateProfile);
  router.patch("/password", limiters.credentials, validate({ body: changePasswordBody }), changePassword);

  router.get("/favorites", listFavorites);
  router.put("/favorites/:slug", validate({ params: favoriteParams }), addFavorite);
  router.delete("/favorites/:slug", validate({ params: favoriteParams }), removeFavorite);

  return router;
}