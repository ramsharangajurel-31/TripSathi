import { Router } from "express";

import {
  addFavorite,
  changePassword,
  deleteAccount,
  exportAccount,
  getProfile,
  listFavorites,
  removeFavorite,
  updateProfile,
} from "../controllers/users.controller.js";
import { requireAuth } from "../middleware/auth.js";
import { noStore } from "../middleware/noStore.js";
import { validate } from "../middleware/validate.js";
import { changePasswordBody, deleteAccountBody, favoriteParams, updateProfileBody } from "../validators/users.js";

/** limiters: from createAuthLimiters(). Every route needs a signed-in user. */
export function createUsersRouter(limiters) {
  const router = Router();

  router.use(noStore, requireAuth);

  router.get("/profile", getProfile);
  router.patch("/profile", limiters.credentials, validate({ body: updateProfileBody }), updateProfile);
  router.patch("/password", limiters.credentials, validate({ body: changePasswordBody }), changePassword);

  // Own data: download a copy, or delete the account (password asked again).
  router.get("/me/export", limiters.credentials, exportAccount);
  router.delete("/me", limiters.credentials, validate({ body: deleteAccountBody }), deleteAccount);

  router.get("/favorites", listFavorites);
  router.put("/favorites/:slug", validate({ params: favoriteParams }), addFavorite);
  router.delete("/favorites/:slug", validate({ params: favoriteParams }), removeFavorite);

  return router;
}