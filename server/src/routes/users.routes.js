import { Router } from "express";

import {
  addFavorite,
  changePassword,
  deleteAccount,
  exportAccount,
  getProfile,
  getRecommendations,
  hideRecommendation,
  listFavorites,
  removeFavorite,
  showAllRecommendations,
  showRecommendation,
  updateProfile,
} from "../controllers/users.controller.js";
import { acceptInvitation, declineInvitation, myInvitations, sharedWithMe } from "../controllers/collaboration.controller.js";
import { requireAuth } from "../middleware/auth.js";
import { noStore } from "../middleware/noStore.js";
import { validate } from "../middleware/validate.js";
import { inviteParams } from "../validators/members.js";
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

  // Trips shared with this person, and invitations waiting for them.
  router.get("/shared-trips", sharedWithMe);
  router.get("/invitations", myInvitations);
  router.post("/invitations/:inviteId/accept", validate({ params: inviteParams }), acceptInvitation);
  router.delete("/invitations/:inviteId", validate({ params: inviteParams }), declineInvitation);

  // Suggested destinations, and the ones the user chose to hide.
  router.get("/recommendations", getRecommendations);
  router.put("/recommendations/hidden/:slug", validate({ params: favoriteParams }), hideRecommendation);
  router.delete("/recommendations/hidden/:slug", validate({ params: favoriteParams }), showRecommendation);
  router.delete("/recommendations/hidden", showAllRecommendations);

  return router;
}