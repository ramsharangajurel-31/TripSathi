import { Router } from "express";

import {
  forgotPassword,
  login,
  logout,
  me,
  refresh,
  register,
  resendVerification,
  resetPassword,
  verifyEmail,
} from "../controllers/auth.controller.js";
import { requireAuth } from "../middleware/auth.js";
import { noStore } from "../middleware/noStore.js";
import { validate } from "../middleware/validate.js";
import { forgotPasswordBody, loginBody, registerBody, resetPasswordBody, verifyEmailBody } from "../validators/auth.js";

/** limiters: { register, login, refresh } from createAuthLimiters(). */
export function createAuthRouter(limiters) {
  const router = Router();

  router.use(noStore);

  router.post("/register", limiters.register, validate({ body: registerBody }), register);
  router.post("/login", limiters.login, validate({ body: loginBody }), login);
  router.post("/refresh", limiters.refresh, refresh);
  router.post("/logout", logout);
  router.get("/me", requireAuth, me);

  router.post("/forgot-password", limiters.mail, validate({ body: forgotPasswordBody }), forgotPassword);
  router.post("/reset-password", limiters.credentials, validate({ body: resetPasswordBody }), resetPassword);
  router.post("/verify-email", limiters.credentials, validate({ body: verifyEmailBody }), verifyEmail);
  router.post("/resend-verification", requireAuth, limiters.mail, resendVerification);

  return router;
}